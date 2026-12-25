package com.nextrack.identity.application.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.NoSuchAlgorithmException;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;

@Component
public class RsaKeyProvider {

    private static final Logger log = LoggerFactory.getLogger(RsaKeyProvider.class);

    private final RSAPublicKey publicKey;
    private final RSAPrivateKey privateKey;

    public RsaKeyProvider(
            @Value("${nextrack.security.rsa-public-key:}") String publicKeyPem,
            @Value("${nextrack.security.rsa-private-key:}") String privateKeyPem
    ) {
        if (publicKeyPem != null && !publicKeyPem.isBlank()
                && privateKeyPem != null && !privateKeyPem.isBlank()) {
            this.publicKey = parsePublicKey(publicKeyPem);
            this.privateKey = parsePrivateKey(privateKeyPem);
            log.info("Loaded persistent RS256 keypair from configuration");
        } else {
            try {
                KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
                generator.initialize(2048);
                KeyPair keyPair = generator.generateKeyPair();
                this.publicKey = (RSAPublicKey) keyPair.getPublic();
                this.privateKey = (RSAPrivateKey) keyPair.getPrivate();
                log.warn("No persistent RS256 keypair configured (NEXTRACK_RSA_PUBLIC_KEY / NEXTRACK_RSA_PRIVATE_KEY); generated ephemeral in-memory keypair");
            } catch (NoSuchAlgorithmException e) {
                throw new IllegalStateException("Failed to initialize RSA key generator", e);
            }
        }
    }

    private RSAPublicKey parsePublicKey(String pem) {
        try {
            String cleaned = pem
                    .replace("-----BEGIN PUBLIC KEY-----", "")
                    .replace("-----END PUBLIC KEY-----", "")
                    .replace("\\n", "")
                    .replaceAll("\\s+", "");
            byte[] decoded = Base64.getDecoder().decode(cleaned);
            return (RSAPublicKey) KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(decoded));
        } catch (Exception e) {
            throw new IllegalStateException("Failed to parse configured RS256 public key", e);
        }
    }

    private RSAPrivateKey parsePrivateKey(String pem) {
        try {
            String cleaned = pem
                    .replace("-----BEGIN PRIVATE KEY-----", "")
                    .replace("-----END PRIVATE KEY-----", "")
                    .replace("\\n", "")
                    .replaceAll("\\s+", "");
            byte[] decoded = Base64.getDecoder().decode(cleaned);
            return (RSAPrivateKey) KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(decoded));
        } catch (Exception e) {
            throw new IllegalStateException("Failed to parse configured RS256 private key (PKCS#8 required)", e);
        }
    }

    public RSAPublicKey getPublicKey() { return publicKey; }
    public RSAPrivateKey getPrivateKey() { return privateKey; }
}
