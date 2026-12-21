package com.guijian.guangxi.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.guijian.guangxi.audit.AuditWriter;
import com.guijian.guangxi.filter.AuditFilter;
import com.guijian.guangxi.filter.AuthFilter;
import com.guijian.guangxi.filter.InputValidationFilter;
import com.guijian.guangxi.filter.RateLimitFilter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.bind.Bindable;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.env.Environment;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.filter.CorsFilter;

import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Filter 注册与 CORS 配置。
 * 业务 Filter 全部通过 FilterRegistrationBean 显式注册，禁止 @Component。
 */
@Configuration
public class WebConfig {

    @Bean
    public FilterRegistrationBean<CorsFilter> corsFilterRegistration(Environment environment) {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(bindList(environment, "cors.allowed-origins",
                List.of("http://localhost:5173")));
        configuration.setAllowedHeaders(bindList(environment, "cors.allowed-headers",
                List.of("Content-Type", "X-Session-Token", "X-Request-Id")));
        configuration.setAllowedMethods(bindList(environment, "cors.allowed-methods",
                List.of("GET", "POST", "OPTIONS")));
        configuration.setAllowCredentials(false);
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", configuration);

        FilterRegistrationBean<CorsFilter> registration = new FilterRegistrationBean<>(new CorsFilter(source));
        registration.setName("corsFilter");
        registration.setOrder(Ordered.HIGHEST_PRECEDENCE);
        registration.addUrlPatterns("/api/*");
        return registration;
    }

    @Bean
    public FilterRegistrationBean<AuditFilter> auditFilterRegistration(AuditWriter auditWriter) {
        FilterRegistrationBean<AuditFilter> registration =
                new FilterRegistrationBean<>(new AuditFilter(auditWriter));
        registration.setName("auditFilter");
        registration.setOrder(50);
        registration.addUrlPatterns("/api/*");
        return registration;
    }

    @Bean
    public FilterRegistrationBean<AuthFilter> authFilterRegistration(
            Environment environment,
            ObjectMapper objectMapper,
            com.guijian.guangxi.session.SessionService sessionService) {
        List<String> whitelist = bindList(environment, "auth.whitelist",
                List.of("/api/session", "/api/health"));
        String tokenPattern = environment.getProperty(
                "auth.token.pattern", "^[A-Za-z0-9_-]{43}$");
        String wwwAuthenticate = environment.getProperty(
                "auth.www-authenticate", "Session realm=\"guijian\"");

        AuthFilter filter = new AuthFilter(
                Pattern.compile(tokenPattern),
                Set.copyOf(whitelist),
                wwwAuthenticate,
                objectMapper,
                sessionService
        );
        FilterRegistrationBean<AuthFilter> registration = new FilterRegistrationBean<>(filter);
        registration.setName("authFilter");
        registration.setOrder(100);
        registration.addUrlPatterns("/api/*");
        return registration;
    }

    @Bean
    public FilterRegistrationBean<RateLimitFilter> rateLimitFilterRegistration(
            ObjectMapper objectMapper,
            @Value("${rate-limit.window-seconds:60}") int windowSeconds,
            @Value("${rate-limit.per-token-content:30}") int perTokenContent,
            @Value("${rate-limit.per-token-ai:10}") int perTokenAi,
            @Value("${rate-limit.per-ip:120}") int perIp,
            @Value("${rate-limit.per-ip-session:10}") int perIpSession) {
        RateLimitFilter filter = new RateLimitFilter(
                windowSeconds, perTokenContent, perTokenAi, perIp, perIpSession, objectMapper);
        FilterRegistrationBean<RateLimitFilter> registration = new FilterRegistrationBean<>(filter);
        registration.setName("rateLimitFilter");
        registration.setOrder(200);
        registration.addUrlPatterns("/api/*");
        return registration;
    }

    @Bean
    public FilterRegistrationBean<InputValidationFilter> inputValidationFilterRegistration(
            ObjectMapper objectMapper,
            @Value("${input-validation.body-limit-text-bytes:16384}") long textBodyLimit,
            @Value("${input-validation.body-limit-vision-bytes:8388608}") long visionBodyLimit) {
        InputValidationFilter filter = new InputValidationFilter(
                textBodyLimit, visionBodyLimit, objectMapper);
        FilterRegistrationBean<InputValidationFilter> registration = new FilterRegistrationBean<>(filter);
        registration.setName("inputValidationFilter");
        registration.setOrder(300);
        registration.addUrlPatterns("/api/*");
        return registration;
    }

    private static List<String> bindList(Environment environment, String key, List<String> fallback) {
        return Binder.get(environment)
                .bind(key, Bindable.listOf(String.class))
                .orElse(fallback);
    }
}
