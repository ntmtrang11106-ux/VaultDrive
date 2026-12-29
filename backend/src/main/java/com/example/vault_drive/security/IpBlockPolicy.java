package com.example.vault_drive.security;

import java.time.LocalDateTime;
import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;

/** One backend instance. All state transitions use server time. */
final class IpBlockPolicy {
    static final String LOCK_ACTION = "Khóa IP 5 phút";
    private static final Set<String> TYPES = Set.of("SQLi", "XSS", "Path Traversal");
    private final Map<String, ArrayDeque<LocalDateTime>> attempts = new HashMap<>();
    private final Map<String, LocalDateTime> blockedUntil = new HashMap<>();
    private LocalDateTime nextCleanup = LocalDateTime.MIN;

    synchronized int activeCount(LocalDateTime now) {
        blockedUntil.values().removeIf(end -> !end.isAfter(now));
        return blockedUntil.size();
    }

    synchronized boolean blocked(String ip, LocalDateTime now) {
        if (!now.isBefore(nextCleanup)) {
            blockedUntil.values().removeIf(end -> !end.isAfter(now));
            attempts.values().removeIf(q -> !q.getLast().isAfter(now.minusMinutes(10)));
            nextCleanup = now.plusMinutes(1);
        }
        return blockedUntil.getOrDefault(ip, LocalDateTime.MIN).isAfter(now);
    }

    synchronized String record(String ip, String type, String action, LocalDateTime now) {
        if (!TYPES.contains(type) || blocked(ip, now)) return action;
        var times = attempts.computeIfAbsent(ip, key -> new ArrayDeque<>());
        times.removeIf(t -> !t.isAfter(now.minusMinutes(10)));
        times.addLast(now);
        if (times.size() < 5) return action;
        attempts.remove(ip);
        blockedUntil.put(ip, now.plusMinutes(5));
        return LOCK_ACTION;
    }

    synchronized void restore(String ip, String action, LocalDateTime detected, LocalDateTime now) {
        if (LOCK_ACTION.equals(action) && detected != null && !detected.isAfter(now)
                && detected.plusMinutes(5).isAfter(now)) {
            blockedUntil.merge(ip, detected.plusMinutes(5), (a, b) -> a.isAfter(b) ? a : b);
        }
    }
}
