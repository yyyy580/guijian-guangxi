package com.guijian.guangxi.legacy.session;

import com.guijian.guangxi.adapter.ChatMessage;
import org.springframework.stereotype.Service;

import java.util.ArrayDeque;
import java.util.Comparator;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 会话管理——多轮对话的记忆中枢。
 *
 * 设计：
 * - 每个前端会话一个 sessionId（后端生成，UUID 截短），SSE 请求带上即可续上上下文；
 * - 内存 Map 存储，仅保留最近 {@link #MAX_ROUNDS} 轮（user+assistant 成对入队）；
 * - 惰性清理：新建会话时顺手淘汰过期（30 分钟未活跃）与超量会话，演示规模足够，
 *   无需引入 Redis 等外部依赖。
 */
@Service
public class ChatSessionService {

    /** 保留最近 N 轮对话（1 轮 = user + assistant 两条） */
    private static final int MAX_ROUNDS = 6;
    /** 会话过期时间：30 分钟无活动即淘汰 */
    private static final long TTL_MS = 30 * 60 * 1000L;
    /** 会话数量上限：超出时先清过期，仍超则淘汰最旧一半 */
    private static final int MAX_SESSIONS = 500;

    private static final class Session {
        final Deque<ChatMessage> history = new ArrayDeque<>();
        volatile long lastActive = System.currentTimeMillis();
    }

    private final Map<String, Session> sessions = new ConcurrentHashMap<>();

    /** 生成新会话 id */
    public String create() {
        sweep();
        String id = UUID.randomUUID().toString().replace("-", "").substring(0, 16);
        sessions.put(id, new Session());
        return id;
    }

    /** 会话历史（按时间序，最多 MAX_ROUNDS 轮）；会话不存在返回空列表 */
    public List<ChatMessage> history(String sessionId) {
        Session s = get(sessionId);
        if (s == null) {
            return List.of();
        }
        synchronized (s) {
            return List.copyOf(s.history);
        }
    }

    /** 上一轮用户问题（指代消解时用于增强检索召回）；无历史返回 null */
    public String lastUserMessage(String sessionId) {
        Session s = get(sessionId);
        if (s == null) {
            return null;
        }
        synchronized (s) {
            for (var it = s.history.descendingIterator(); it.hasNext(); ) {
                ChatMessage m = it.next();
                if ("user".equals(m.role())) {
                    return m.content();
                }
            }
        }
        return null;
    }

    /** 追加一轮完整问答（回答为空则不记，避免污染上下文） */
    public void append(String sessionId, String question, String answer) {
        Session s = get(sessionId);
        if (s == null || answer == null || answer.isBlank()) {
            return;
        }
        synchronized (s) {
            s.history.addLast(ChatMessage.user(question));
            s.history.addLast(ChatMessage.assistant(answer));
            while (s.history.size() > MAX_ROUNDS * 2) {
                s.history.pollFirst();
            }
        }
    }

    private Session get(String sessionId) {
        if (sessionId == null || sessionId.isBlank()) {
            return null;
        }
        Session s = sessions.get(sessionId);
        if (s != null) {
            s.lastActive = System.currentTimeMillis();
        }
        return s;
    }

    private void sweep() {
        if (sessions.size() <= MAX_SESSIONS) {
            return;
        }
        long now = System.currentTimeMillis();
        sessions.entrySet().removeIf(e -> now - e.getValue().lastActive > TTL_MS);
        if (sessions.size() > MAX_SESSIONS) {
            sessions.entrySet().stream()
                    .sorted(Comparator.comparingLong(e -> e.getValue().lastActive))
                    .limit(sessions.size() / 2)
                    .map(Map.Entry::getKey)
                    .forEach(sessions::remove);
        }
    }
}
