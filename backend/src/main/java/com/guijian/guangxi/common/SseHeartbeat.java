package com.guijian.guangxi.common;

import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * SSE 心跳（CT-05）：每 15 秒发送一条 {@code : ping} 注释帧，防止代理按空闲超时断流。
 *
 * <p>流完成时自动取消定时任务；发送失败（客户端已断开）时自取消，避免线程与定时器泄漏。
 * 超时取消与补发 {@code error} 终态由各 Controller 的 {@code onTimeout} 负责
 * （{@code SseEmitter.onTimeout} 为覆盖语义，helper 不得注册，否则会覆盖业务回调）。</p>
 */
public final class SseHeartbeat {

    private static final long PERIOD_MILLIS = 15_000L;

    private static final ScheduledExecutorService SCHEDULER = Executors.newSingleThreadScheduledExecutor(runnable -> {
        Thread thread = new Thread(runnable, "sse-heartbeat");
        thread.setDaemon(true);
        return thread;
    });

    private SseHeartbeat() {
    }

    /**
     * 启动心跳：首次延迟 15 秒，之后每 15 秒一次；返回的 future 供调用方或回调取消。
     */
    public static ScheduledFuture<?> start(SseEmitter emitter) {
        AtomicReference<ScheduledFuture<?>> self = new AtomicReference<>();
        ScheduledFuture<?> future = SCHEDULER.scheduleAtFixedRate(() -> {
            try {
                emitter.send(SseEmitter.event().comment("ping"));
            } catch (IOException | IllegalStateException e) {
                ScheduledFuture<?> current = self.get();
                if (current != null) {
                    current.cancel(false);
                }
            }
        }, PERIOD_MILLIS, PERIOD_MILLIS, TimeUnit.MILLISECONDS);
        self.set(future);
        emitter.onCompletion(() -> future.cancel(false));
        return future;
    }
}
