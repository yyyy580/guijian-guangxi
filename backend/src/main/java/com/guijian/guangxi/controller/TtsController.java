package com.guijian.guangxi.controller;

import com.guijian.guangxi.adapter.LlmException;
import com.guijian.guangxi.adapter.TtsAdapter;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/**
 * 语音合成（EXT-04）：服务端 TTS → 前端 speechSynthesis → 字幕模式。
 *
 * <p>无 Bean（如 zhipu 模式暂无实现）、未实现、空音频或上游异常，一律 HTTP 200 +
 * {@code DegradedEnvelope}（{@code code=TTS_UNAVAILABLE}）并带响应头 {@code X-Degraded: tts}，
 * 不返回 5xx。协议层降级由前端负责，后端只给降级信号。</p>
 */
@RestController
@RequestMapping("/api/tts")
public class TtsController {

    private static final String DEGRADED_MESSAGE = "语音暂不可用，已切换为字幕模式。";

    private final ObjectProvider<TtsAdapter> ttsAdapterProvider;
    private final String ttsModel;

    public TtsController(ObjectProvider<TtsAdapter> ttsAdapterProvider,
                         @Value("${app.tts.model}") String ttsModel) {
        this.ttsAdapterProvider = ttsAdapterProvider;
        this.ttsModel = ttsModel;
    }

    @PostMapping
    public ResponseEntity<Object> synthesizeSpeech(@RequestBody TtsRequest request,
                                                   HttpServletRequest httpRequest) {
        httpRequest.setAttribute("audit.model", ttsModel);
        TtsAdapter adapter = ttsAdapterProvider.getIfAvailable();
        if (adapter == null) {
            return degraded(httpRequest);
        }
        try {
            byte[] audio = adapter.synthesizeSpeech(request.text());
            if (audio == null || audio.length == 0) {
                return degraded(httpRequest);
            }
            return ResponseEntity.ok()
                    .contentType(MediaType.parseMediaType("audio/wav"))
                    .body(audio);
        } catch (LlmException e) {
            return degraded(httpRequest);
        } catch (UnsupportedOperationException e) {
            return degraded(httpRequest);
        } catch (RuntimeException e) {
            return degraded(httpRequest);
        }
    }

    private static ResponseEntity<Object> degraded(HttpServletRequest httpRequest) {
        httpRequest.setAttribute("audit.degraded", true);
        DegradedEnvelope body = new DegradedEnvelope(
                true, "TTS_UNAVAILABLE", DEGRADED_MESSAGE, requestId(httpRequest));
        return ResponseEntity.ok().header("X-Degraded", "tts").body(body);
    }

    private static String requestId(HttpServletRequest request) {
        Object value = request.getAttribute("requestId");
        return value instanceof String text && !text.isBlank() ? text : UUID.randomUUID().toString();
    }

    public record TtsRequest(String text) {
    }

    public record DegradedEnvelope(boolean degraded, String code, String message, String requestId) {
    }
}
