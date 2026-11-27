# ==============================================================================
# NexTrack Backend — Multi-Stage Production Dockerfile
# Runtime: Java 21 LTS (Eclipse Temurin)
# ==============================================================================

# Stage 1: Build & Package
FROM eclipse-temurin:21-jdk-alpine AS builder
WORKDIR /workspace

# Copy Gradle wrapper and configuration
COPY gradlew .
COPY gradle gradle
COPY build.gradle settings.gradle ./
RUN chmod +x gradlew

# Cache dependencies
RUN ./gradlew dependencies --no-daemon || true

# Copy source code and build executable Spring Boot JAR
COPY src src
RUN ./gradlew bootJar --no-daemon -x test

# Stage 2: Minimal Production JRE Image
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

# Create unprivileged application user
RUN addgroup -S nextrack && adduser -S nextrack -G nextrack
USER nextrack

# Copy JAR from builder
COPY --from=builder --chown=nextrack:nextrack /workspace/build/libs/nextrack-backend-*.jar app.jar

ENV SERVER_PORT=8080
ENV SPRING_PROFILES_ACTIVE=prod
EXPOSE 8080

ENTRYPOINT ["java", "-XX:+UseG1GC", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]
