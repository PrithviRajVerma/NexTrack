package com.nextrack.attachment.application.port;

import com.nextrack.shared.exception.StorageOperationException;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3ClientBuilder;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectRequest;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;

@Component
@ConditionalOnProperty(name = "nextrack.attachments.storage-type", havingValue = "s3")
public class S3StorageAdapter implements StorageAdapter {

    private static final Logger log = LoggerFactory.getLogger(S3StorageAdapter.class);

    private final S3Client s3Client;
    private final String bucket;
    private final String keyPrefix;

    public S3StorageAdapter(S3StorageProperties properties) {
        if (properties.getBucket() == null || properties.getBucket().isBlank()) {
            throw new IllegalStateException("nextrack.attachments.s3.bucket must be configured when storage-type=s3");
        }
        this.bucket = properties.getBucket().trim();
        this.keyPrefix = normalizePrefix(properties.getKeyPrefix());
        this.s3Client = buildS3Client(properties);
        log.info("Initialized S3 attachment storage adapter for bucket '{}' (region={})", this.bucket, properties.getRegion());
    }

    @Override
    public void store(String storageKey, InputStream inputStream, long expectedSize) {
        String objectKey = resolveObjectKey(storageKey);
        try {
            PutObjectRequest request = PutObjectRequest.builder()
                    .bucket(bucket)
                    .key(objectKey)
                    .build();

            RequestBody body = expectedSize > 0
                    ? RequestBody.fromInputStream(inputStream, expectedSize)
                    : RequestBody.fromBytes(inputStream.readAllBytes());

            s3Client.putObject(request, body);
        } catch (IOException | RuntimeException e) {
            throw new StorageOperationException("Failed to store file in S3 for key: " + storageKey, e);
        }
    }

    @Override
    public InputStream load(String storageKey) {
        String objectKey = resolveObjectKey(storageKey);
        try {
            GetObjectRequest request = GetObjectRequest.builder()
                    .bucket(bucket)
                    .key(objectKey)
                    .build();
            return s3Client.getObject(request);
        } catch (NoSuchKeyException e) {
            throw new StorageOperationException("File not found in S3 for key: " + storageKey, e);
        } catch (RuntimeException e) {
            throw new StorageOperationException("Failed to load file from S3 for key: " + storageKey, e);
        }
    }

    @Override
    public void delete(String storageKey) {
        String objectKey = resolveObjectKey(storageKey);
        try {
            DeleteObjectRequest request = DeleteObjectRequest.builder()
                    .bucket(bucket)
                    .key(objectKey)
                    .build();
            s3Client.deleteObject(request);
            log.debug("Deleted S3 object {}", objectKey);
        } catch (RuntimeException e) {
            log.warn("Failed to delete S3 object {}: {}", objectKey, e.getMessage());
        }
    }

    @Override
    public boolean exists(String storageKey) {
        String objectKey = resolveObjectKey(storageKey);
        try {
            HeadObjectRequest request = HeadObjectRequest.builder()
                    .bucket(bucket)
                    .key(objectKey)
                    .build();
            s3Client.headObject(request);
            return true;
        } catch (NoSuchKeyException e) {
            return false;
        } catch (S3Exception e) {
            if (e.statusCode() == 404) {
                return false;
            }
            throw new StorageOperationException("Failed to check S3 object existence for key: " + storageKey, e);
        }
    }

    @PreDestroy
    public void shutdown() {
        s3Client.close();
    }

    private S3Client buildS3Client(S3StorageProperties properties) {
        S3ClientBuilder builder = S3Client.builder()
                .region(Region.of(properties.getRegion()));

        if (properties.getAccessKey() != null && !properties.getAccessKey().isBlank()
                && properties.getSecretKey() != null && !properties.getSecretKey().isBlank()) {
            builder.credentialsProvider(StaticCredentialsProvider.create(
                    AwsBasicCredentials.create(properties.getAccessKey(), properties.getSecretKey())
            ));
        } else {
            builder.credentialsProvider(DefaultCredentialsProvider.create());
        }

        if (properties.getEndpoint() != null && !properties.getEndpoint().isBlank()) {
            builder.endpointOverride(URI.create(properties.getEndpoint().trim()));
        }

        if (properties.isPathStyleAccess()) {
            builder.serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build());
        }

        return builder.build();
    }

    private String resolveObjectKey(String storageKey) {
        if (storageKey == null || storageKey.isBlank()) {
            throw new IllegalArgumentException("Storage key must not be blank");
        }
        String sanitizedKey = storageKey.replaceAll("[^a-zA-Z0-9._-]", "_");
        return keyPrefix.isEmpty() ? sanitizedKey : keyPrefix + "/" + sanitizedKey;
    }

    private static String normalizePrefix(String prefix) {
        if (prefix == null) {
            return "";
        }
        return prefix.trim().replaceAll("^/+|/+$", "");
    }
}
