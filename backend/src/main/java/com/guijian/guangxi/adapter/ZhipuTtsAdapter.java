package com.guijian.guangxi.adapter;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/**
 * 智谱 GLM-TTS 适配器（EXT-04）：POST {base-url} 的语音合成端点，非流式 wav。
 *
 * <p>所有失败（无 Key、空文本、非 2xx、空音频、网络异常、中断）统一抛 {@link LlmException}，
 * 由 TtsController 捕获后返回 200 {@code DegradedEnvelope}（code=TTS_UNAVAILABLE）。
 * 连接超时 5000ms、总超时 30000ms（EXT-04）。与 StubTtsAdapter 通过 provider 互斥激活。</p>
 */
@Component
@ConditionalOnProperty(name = "app.tts.provider", havingValue = "zhipu")
public class ZhipuTtsAdapter implements TtsAdapter {

    private static final Duration CONNECT_TIMEOUT = Duration.ofMillis(5_000);

    private static final Duration REQUEST_TIMEOUT = Duration.ofMillis(30_000);

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(CONNECT_TIMEOUT)
            .build();

    private final ObjectMapper objectMapper = new ObjectMapper();

    private final String baseUrl;
    private final String apiKey;
    private final String model;
    private final String voice;

    public ZhipuTtsAdapter(@Value("${app.tts.base-url:https://open.bigmodel.cn/api/paas/v4}") String baseUrl,
                           @Value("${app.tts.api-key:}") String apiKey,
                           @Value("${app.tts.model:glm-tts}") String model,
                           @Value("${app.tts.voice:tongtong}") String voice) {
        this.baseUrl = baseUrl;
        this.apiKey = apiKey;
        this.model = model;
        this.voice = voice;
    }

    @Override
    public byte[] synthesize(String text) {
        if (apiKey == null || apiKey.isBlank()) {
            throw new LlmException("未配置 TTS_API_KEY", false);
        }
        if (text == null || text.isBlank()) {
            throw new LlmException("text 为空", false);
        }
        ObjectNode body = objectMapper.createObjectNode();
        body.put("model", model);
        body.put("input", text);
        body.put("voice", voice);
        body.put("response_format", "wav");

        HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl + "/audio/speech"))
                .timeout(REQUEST_TIMEOUT)
                .header("Authorization", "Bearer " + apiKey)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body.toString()))
                .build();
        try {
            HttpResponse<byte[]> response = httpClient.send(request, HttpResponse.BodyHandlers.ofByteArray());
            int status = response.statusCode();
            if (status < 200 || status >= 300) {
                throw new LlmException("智谱 TTS 失败：HTTP " + status, status == 429 || status >= 500);
            }
            byte[] audio = response.body();
            if (audio == null || audio.length == 0) {
                throw new LlmException("智谱 TTS 返回空音频", false);
            }
            return audio;
        } catch (IOException e) {
            throw new LlmException("智谱 TTS 调用失败", true, e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new LlmException("智谱 TTS 被中断", true, e);
        }
    }
}
