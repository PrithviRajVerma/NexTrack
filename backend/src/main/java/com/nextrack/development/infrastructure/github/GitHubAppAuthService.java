package com.nextrack.development.infrastructure.github;

import com.auth0.jwt.JWT;
import com.auth0.jwt.algorithms.Algorithm;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.bouncycastle.asn1.pkcs.PrivateKeyInfo;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.bouncycastle.openssl.PEMKeyPair;
import org.bouncycastle.openssl.PEMParser;
import org.bouncycastle.openssl.jcajce.JcaPEMKeyConverter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.io.StringReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.Security;
import java.security.interfaces.RSAPrivateKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class GitHubAppAuthService {

    private static final Logger log = LoggerFactory.getLogger(GitHubAppAuthService.class);

    static {
        if (Security.getProvider(BouncyCastleProvider.PROVIDER_NAME) == null) {
            Security.addProvider(new BouncyCastleProvider());
        }
    }

    private final GitHubAppProperties properties;
    private final Map<Long, CachedInstallationToken> tokenCache = new ConcurrentHashMap<>();
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();
    private final ObjectMapper objectMapper = new ObjectMapper();

    public record GitHubRepoSummary(
            String externalRepoId,
            String name,
            String fullName,
            String htmlUrl,
            String defaultBranch
    ) {}

    public record GitHubInstallationSummary(
            Long installationId,
            String accountName,
            String repositorySelection
    ) {}

    public record CachedInstallationToken(String token, Instant expiresAt) {
        public boolean isFresh() {
            // Proactive refresh if less than 10 minutes remain on 60-minute token
            return Instant.now().isBefore(expiresAt.minus(10, ChronoUnit.MINUTES));
        }
    }

    public GitHubAppAuthService(GitHubAppProperties properties) {
        this.properties = properties;
    }

    /**
     * Parses an RSA private key string supporting both PKCS#1 and PKCS#8 PEM formats.
     */
    public RSAPrivateKey parsePrivateKey(String pemContent) {
        if (pemContent == null || pemContent.isBlank()) {
            throw new IllegalArgumentException("Private key PEM content cannot be null or empty");
        }

        try (PEMParser pemParser = new PEMParser(new StringReader(pemContent))) {
            Object parsedObject = pemParser.readObject();
            JcaPEMKeyConverter converter = new JcaPEMKeyConverter().setProvider(BouncyCastleProvider.PROVIDER_NAME);

            PrivateKey privateKey = null;
            if (parsedObject instanceof PEMKeyPair keyPair) {
                // PKCS#1 format (BEGIN RSA PRIVATE KEY)
                privateKey = converter.getPrivateKey(keyPair.getPrivateKeyInfo());
            } else if (parsedObject instanceof PrivateKeyInfo pki) {
                // PKCS#8 format (BEGIN PRIVATE KEY)
                privateKey = converter.getPrivateKey(pki);
            }

            if (privateKey instanceof RSAPrivateKey rsaKey) {
                return rsaKey;
            }

            // Fallback: Attempt standard base64 DER decoding if raw base64 was provided
            String cleaned = pemContent
                    .replace("-----BEGIN RSA PRIVATE KEY-----", "")
                    .replace("-----END RSA PRIVATE KEY-----", "")
                    .replace("-----BEGIN PRIVATE KEY-----", "")
                    .replace("-----END PRIVATE KEY-----", "")
                    .replaceAll("\\s+", "");

            byte[] decoded = Base64.getDecoder().decode(cleaned);
            PKCS8EncodedKeySpec spec = new PKCS8EncodedKeySpec(decoded);
            KeyFactory kf = KeyFactory.getInstance("RSA");
            return (RSAPrivateKey) kf.generatePrivate(spec);
        } catch (Exception ex) {
            throw new IllegalArgumentException("Failed to parse RSA private key: " + ex.getMessage(), ex);
        }
    }

    /**
     * Generates an ephemeral RS256 JWT for GitHub App authentication (10-minute validity).
     */
    public String generateAppJwt() {
        String pem = properties.getPrivateKey();
        if (pem == null || pem.isBlank()) {
            throw new IllegalStateException("GitHub App private key is not configured in application properties");
        }

        RSAPrivateKey privateKey = parsePrivateKey(pem);
        return generateAppJwtWithKey(properties.getAppId(), privateKey);
    }

    /**
     * Generates an RS256 JWT with a specific app ID and private key.
     */
    public String generateAppJwtWithKey(String appId, RSAPrivateKey privateKey) {
        Instant now = Instant.now();
        Algorithm algorithm = Algorithm.RSA256(null, privateKey);

        return JWT.create()
                .withIssuer(appId)
                .withIssuedAt(Date.from(now.minusSeconds(60))) // clock drift allowance
                .withExpiresAt(Date.from(now.plusSeconds(600))) // 10 minutes maximum allowed by GitHub
                .sign(algorithm);
    }

    /**
     * Retrieves an installation access token from cache or exchanges JWT for a new token.
     */
    public String getInstallationToken(Long installationId) {
        CachedInstallationToken cached = tokenCache.get(installationId);
        if (cached != null && cached.isFresh()) {
            return cached.token();
        }

        // Check if private key is present to generate live token
        String pem = properties.getPrivateKey();
        if (pem == null || pem.isBlank()) {
            // Graceful fallback token for test or unconfigured environments
            String mockToken = "ghs_mock_token_for_installation_" + installationId;
            cacheInstallationToken(installationId, mockToken, Instant.now().plus(60, ChronoUnit.MINUTES));
            return mockToken;
        }

        String freshToken = fetchInstallationTokenFromGitHub(installationId);
        cacheInstallationToken(installationId, freshToken, Instant.now().plus(60, ChronoUnit.MINUTES));
        return freshToken;
    }

    /**
     * Exchanges an RS256 App JWT for an installation access token via GitHub's REST API.
     */
    protected String fetchInstallationTokenFromGitHub(Long installationId) {
        String appJwt = generateAppJwt();
        String baseUrl = properties.getApiBaseUrl().replaceAll("/+$", "");
        String url = baseUrl + "/app/installations/" + installationId + "/access_tokens";

        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Bearer " + appJwt)
                    .header("Accept", "application/vnd.github+json")
                    .header("X-GitHub-Api-Version", "2022-11-28")
                    .POST(HttpRequest.BodyPublishers.noBody())
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new IllegalStateException("GitHub API returned HTTP " + response.statusCode() + ": " + response.body());
            }

            JsonNode root = objectMapper.readTree(response.body());
            String token = root.path("token").asText("");
            if (token.isBlank()) {
                throw new IllegalStateException("GitHub API response did not include an installation token");
            }
            return token;
        } catch (IllegalStateException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to fetch installation token from GitHub: " + ex.getMessage(), ex);
        }
    }

    /**
     * Fetches repositories accessible to a GitHub App installation.
     */
    public List<GitHubRepoSummary> listInstallationRepositories(Long installationId) {
        String token = getInstallationToken(installationId);
        if (token.startsWith("ghs_mock_token_")) {
            throw new IllegalStateException(
                    "GitHub App private key is not configured; cannot sync repositories from GitHub API"
            );
        }

        String baseUrl = properties.getApiBaseUrl().replaceAll("/+$", "");
        String url = baseUrl + "/installation/repositories?per_page=100";

        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Bearer " + token)
                    .header("Accept", "application/vnd.github+json")
                    .header("X-GitHub-Api-Version", "2022-11-28")
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new IllegalStateException("GitHub API returned HTTP " + response.statusCode() + ": " + response.body());
            }

            JsonNode root = objectMapper.readTree(response.body());
            JsonNode reposNode = root.path("repositories");
            List<GitHubRepoSummary> results = new ArrayList<>();
            if (reposNode.isArray()) {
                for (JsonNode repo : reposNode) {
                    results.add(new GitHubRepoSummary(
                            repo.path("id").asText(),
                            repo.path("name").asText(),
                            repo.path("full_name").asText(),
                            repo.path("html_url").asText(),
                            repo.path("default_branch").asText("main")
                    ));
                }
            }
            return results;
        } catch (IllegalStateException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to list installation repositories from GitHub: " + ex.getMessage(), ex);
        }
    }

    /**
     * Fetches metadata for a GitHub App installation using an RS256 App JWT.
     */
    public GitHubInstallationSummary fetchInstallationDetails(Long installationId) {
        String appJwt = generateAppJwt();
        String baseUrl = properties.getApiBaseUrl().replaceAll("/+$", "");
        String url = baseUrl + "/app/installations/" + installationId;

        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Bearer " + appJwt)
                    .header("Accept", "application/vnd.github+json")
                    .header("X-GitHub-Api-Version", "2022-11-28")
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new IllegalStateException("GitHub API returned HTTP " + response.statusCode() + ": " + response.body());
            }

            JsonNode root = objectMapper.readTree(response.body());
            String accountName = root.path("account").path("login").asText("");
            if (accountName.isBlank()) {
                throw new IllegalStateException("GitHub installation response did not include account.login");
            }
            String repositorySelection = root.path("repository_selection").asText("selected");
            return new GitHubInstallationSummary(installationId, accountName, repositorySelection);
        } catch (IllegalStateException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to fetch installation details from GitHub: " + ex.getMessage(), ex);
        }
    }

    public void cacheInstallationToken(Long installationId, String token, Instant expiresAt) {
        tokenCache.put(installationId, new CachedInstallationToken(token, expiresAt));
    }

    public void clearTokenCache() {
        tokenCache.clear();
    }

    public Map<Long, CachedInstallationToken> getTokenCache() {
        return tokenCache;
    }
}
