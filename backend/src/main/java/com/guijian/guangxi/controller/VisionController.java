package com.guijian.guangxi.controller;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.guijian.guangxi.adapter.LlmException;
import com.guijian.guangxi.adapter.LlmRouter;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Base64;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * 多模态识景（MUST-07 / EXT-02）。
 *
 * <p>MUST-07：图片解码后必须 ≤5 MiB，超限按客户端参数错误返回 400 {@code INVALID_ARGUMENT}。
 * EXT-02：上游不可用（连接超时、非 2xx、base64 解析失败、未实现）一律 HTTP 200 +
 * {@code DegradedEnvelope}，并带响应头 {@code X-Degraded: vision}，不返回 5xx。</p>
 */
@RestController
@RequestMapping("/api/vision")
public class VisionController {

    private static final long MAX_IMAGE_BYTES = 5L * 1024 * 1024;

    private static final String BASE64_MARK = ";base64,";

    private static final String DEFAULT_HINT = "描述这张图片";

    private static final String DEGRADED_MESSAGE =
            "识景服务暂时不可用，请稍后重试；你仍可查看景点图文介绍或直接向 AI 提问。";

    private static final Pattern IMAGE_PREFIX =
            Pattern.compile("^data:image/(jpeg|png|webp);base64,");

    private final LlmRouter llmRouter;
    private final String visionModel;

    public VisionController(LlmRouter llmRouter, @Value("${app.llm.vision-model}") String visionModel) {
        this.llmRouter = llmRouter;
        this.visionModel = visionModel;
    }

    @PostMapping
    public ResponseEntity<Object> analyzeImage(@RequestBody VisionRequest request,
                                               HttpServletRequest httpRequest) {
        httpRequest.setAttribute("audit.model", visionModel);
        String image = request.image();
        if (image == null || !IMAGE_PREFIX.matcher(image).find()) {
            return badRequest("图片格式不合法。", httpRequest);
        }
        String base64 = image.substring(image.indexOf(BASE64_MARK) + BASE64_MARK.length());
        try {
            byte[] decoded = Base64.getDecoder().decode(base64);
            if (decoded.length > MAX_IMAGE_BYTES) {
                return badRequest("图片解码后超过 5 MiB。", httpRequest);
            }
            String prompt = request.hint() != null ? request.hint() : DEFAULT_HINT;
            String summary = llmRouter.seeImage(prompt, image);
            return ResponseEntity.ok(new VisionResult(summary, null));
        } catch (LlmException e) {
            return degraded(httpRequest);
        } catch (RuntimeException e) {
            return degraded(httpRequest);
        }
    }

    private static ResponseEntity<Object> degraded(HttpServletRequest httpRequest) {
        httpRequest.setAttribute("audit.degraded", true);
        DegradedEnvelope body = new DegradedEnvelope(
                true, "VISION_UNAVAILABLE", DEGRADED_MESSAGE, requestId(httpRequest));
        return ResponseEntity.ok().header("X-Degraded", "vision").body(body);
    }

    private static ResponseEntity<Object> badRequest(String message, HttpServletRequest httpRequest) {
        return ResponseEntity.badRequest()
                .body(new ErrorEnvelope("INVALID_ARGUMENT", message, requestId(httpRequest)));
    }

    private static String requestId(HttpServletRequest request) {
        Object value = request.getAttribute("requestId");
        return value instanceof String text && !text.isBlank() ? text : UUID.randomUUID().toString();
    }

    public record VisionRequest(String image, String hint) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record VisionResult(String summary, Object narrative) {
    }

    public record DegradedEnvelope(boolean degraded, String code, String message, String requestId) {
    }

    public record ErrorEnvelope(String code, String message, String requestId) {
    }
}
