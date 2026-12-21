package com.guijian.guangxi.audit;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.stream.Stream;

/**
 * 审计日志写入器：追加 JSONL，按天轮转，保留最近 7 天。
 */
@Component
public class AuditWriter {

    private static final Logger log = LoggerFactory.getLogger(AuditWriter.class);

    private final Path logPath;
    private final int retentionDays;
    private final ObjectMapper objectMapper;
    private final Object writeLock = new Object();

    private LocalDate currentDate;

    public AuditWriter(@Value("${audit.log.path:logs/audit.jsonl}") String logPath,
                       @Value("${audit.log.retention-days:7}") int retentionDays,
                       ObjectMapper objectMapper) {
        this.logPath = Path.of(logPath);
        this.retentionDays = Math.max(1, retentionDays);
        this.objectMapper = objectMapper;
    }

    @PostConstruct
    public void cleanupOnStartup() {
        cleanupOldFiles(LocalDate.now());
    }

    public void write(AuditRecord record) {
        try {
            if (record.getTs() == null) {
                record.setTs(Instant.now().toString());
            }
            String line = objectMapper.writeValueAsString(record) + System.lineSeparator();
            synchronized (writeLock) {
                LocalDate today = LocalDate.now();
                rotateIfNeeded(today);
                Path parent = logPath.getParent();
                if (parent != null) {
                    Files.createDirectories(parent);
                }
                Files.write(logPath, line.getBytes(StandardCharsets.UTF_8),
                        StandardOpenOption.CREATE, StandardOpenOption.APPEND);
                cleanupOldFiles(today);
            }
        } catch (Exception e) {
            // 审计失败不得影响业务响应；日志中不输出记录内容，避免敏感字段泄漏。
            log.warn("Failed to write audit record: {}", e.getMessage());
        }
    }

    private void rotateIfNeeded(LocalDate today) throws IOException {
        if (currentDate == null) {
            if (Files.exists(logPath)) {
                LocalDate fileDate = Files.getLastModifiedTime(logPath)
                        .toInstant()
                        .atZone(ZoneId.systemDefault())
                        .toLocalDate();
                if (!fileDate.equals(today)) {
                    archive(logPath, fileDate);
                }
            }
            currentDate = today;
            return;
        }
        if (!currentDate.equals(today)) {
            if (Files.exists(logPath)) {
                archive(logPath, currentDate);
            }
            currentDate = today;
            cleanupOldFiles(today);
        }
    }

    private void archive(Path source, LocalDate date) throws IOException {
        Path rotated = source.resolveSibling(source.getFileName().toString() + "." + date);
        Files.move(source, rotated, java.nio.file.StandardCopyOption.REPLACE_EXISTING);
    }

    private void cleanupOldFiles(LocalDate today) {
        Path parent = logPath.getParent();
        if (parent == null || !Files.isDirectory(parent)) {
            return;
        }
        String prefix = logPath.getFileName().toString() + ".";
        LocalDate cutoff = today.minusDays(retentionDays - 1L);
        try (Stream<Path> files = Files.list(parent)) {
            files.filter(Files::isRegularFile)
                    .filter(path -> path.getFileName().toString().startsWith(prefix))
                    .forEach(path -> {
                        String suffix = path.getFileName().toString().substring(prefix.length());
                        try {
                            LocalDate date = LocalDate.parse(suffix);
                            if (date.isBefore(cutoff)) {
                                Files.deleteIfExists(path);
                            }
                        } catch (Exception ignored) {
                            // 非日期后缀文件不处理。
                        }
                    });
        } catch (IOException e) {
            log.warn("Failed to cleanup audit logs: {}", e.getMessage());
        }
    }
}
