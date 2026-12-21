package com.guijian.guangxi.config;

import io.github.cdimascio.dotenv.Dotenv;
import io.github.cdimascio.dotenv.DotenvEntry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 阶段 9 P0-5：启动时自动加载 .env 到 Spring Environment。
 *
 * <p>查找顺序（相对进程工作目录）：{@code ./.env}、{@code ../.env}、{@code backend/.env}，命中首个存在的文件即止。
 * 在 {@code backend/} 下执行 {@code mvn spring-boot:run} / {@code java -jar} 时命中 {@code ../.env}（仓库根模板）；
 * 在仓库根执行时命中 {@code ./.env}。未找到 .env 时不报错（CI / 容器环境直接用进程环境变量）。</p>
 *
 * <p>加载的条目以最低优先级加入（addLast），因此进程环境变量 / JVM 参数 / application.yml 显式值优先。
 * 日志只记录文件路径与条目数，绝不打印值（密钥不得入日志）。</p>
 *
 * <p>注册于 {@code META-INF/spring.factories}（Spring Boot 3.x 通过该文件加载 EnvironmentPostProcessor）。</p>
 */
public class DotenvEnvironmentPostProcessor implements EnvironmentPostProcessor {

    private static final Logger log = LoggerFactory.getLogger(DotenvEnvironmentPostProcessor.class);
    private static final List<Path> CANDIDATES = List.of(
            Path.of(".env"),
            Path.of("..", ".env"),
            Path.of("backend", ".env"));

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        for (Path candidate : CANDIDATES) {
            if (!Files.isRegularFile(candidate)) {
                continue;
            }
            Path absolute = candidate.toAbsolutePath().normalize();
            try {
                Dotenv dotenv = Dotenv.configure()
                        .directory(absolute.getParent().toString())
                        .filename(absolute.getFileName().toString())
                        .ignoreIfMalformed()
                        .ignoreIfMissing()
                        .load();
                Map<String, Object> values = new LinkedHashMap<>();
                for (DotenvEntry entry : dotenv.entries(Dotenv.Filter.DECLARED_IN_ENV_FILE)) {
                    values.put(entry.getKey(), entry.getValue());
                }
                environment.getPropertySources().addLast(
                        new MapPropertySource("dotenv:" + absolute, values));
                log.info("已加载 .env 配置：{}（{} 项，值不打印；进程环境变量优先）", absolute, values.size());
            } catch (RuntimeException e) {
                log.warn("加载 .env 失败（已忽略）：{}：{}", absolute, e.getMessage());
            }
            return;
        }
    }
}
