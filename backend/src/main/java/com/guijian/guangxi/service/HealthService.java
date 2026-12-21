package com.guijian.guangxi.service;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import com.guijian.guangxi.adapter.CircuitBreaker;

/**
 * 健康检查（BE-13）：只做配置、本地资源与本地熔断状态检查，不发起任何外部调用。
 *
 * <p>返回 {@code true} 表示 UP，{@code false} 表示 DOWN；任何检查异常一律视为 DOWN，不向上抛出。</p>
 */
@Service
public class HealthService {

    private final String llmProvider;

    private final String llmApiKey;

    private final String llmModel;

    private final String ttsProvider;

    private final String ttsApiKey;

    private final String contentPath;

    private final CircuitBreaker circuitBreaker;

    public HealthService(@Value("${app.llm.provider:stub}") String llmProvider,
                         @Value("${app.llm.api-key:}") String llmApiKey,
                         @Value("${app.llm.model:glm-4-flash}") String llmModel,
                         @Value("${app.tts.provider:stub}") String ttsProvider,
                         @Value("${app.tts.api-key:}") String ttsApiKey,
                         @Value("${app.content.path:../content}") String contentPath,
                         CircuitBreaker circuitBreaker) {
        this.llmProvider = llmProvider;
        this.llmApiKey = llmApiKey;
        this.llmModel = llmModel;
        this.ttsProvider = ttsProvider;
        this.ttsApiKey = ttsApiKey;
        this.contentPath = contentPath;
        this.circuitBreaker = circuitBreaker;
    }

    /**
     * LLM 是否可用：stub 恒 UP；zhipu 要求 Key 非空且 T1 模型未熔断（均为本地检查，不调 API）；其余取值视为 DOWN。
     */
    public boolean isLlmUp() {
        if ("stub".equalsIgnoreCase(llmProvider)) {
            return true;
        }
        if ("zhipu".equalsIgnoreCase(llmProvider)) {
            return notBlank(llmApiKey) && !circuitBreaker.isOpen(llmModel);
        }
        return false;
    }

    /**
     * TTS 配置是否可用：stub 恒 UP；zhipu 仅要求 Key 非空（不调 API）；其余取值视为 DOWN。
     */
    public boolean isTtsUp() {
        if ("stub".equalsIgnoreCase(ttsProvider)) {
            return true;
        }
        if ("zhipu".equalsIgnoreCase(ttsProvider)) {
            return notBlank(ttsApiKey);
        }
        return false;
    }

    /**
     * 内容目录是否可用：目录存在且可读。
     */
    public boolean isContentUp() {
        try {
            Path path = Paths.get(contentPath);
            return Files.isDirectory(path) && Files.isReadable(path);
        } catch (RuntimeException e) {
            return false;
        }
    }

    private static boolean notBlank(String value) {
        return value != null && !value.isBlank();
    }
}
