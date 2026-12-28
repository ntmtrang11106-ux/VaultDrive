package com.example.vault_drive.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "blocked_ips")
public class IpBlock {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, unique = true, length = 64)
    private String ip;
    @Column(nullable = false)
    private LocalDateTime blockedAt;
    @Column(nullable = false, length = 64)
    private String triggerType;

    protected IpBlock() {}

    public IpBlock(SecurityLog event) {
        ip = event.getIp();
        blockedAt = event.getDetectedAt();
        triggerType = event.getType();
    }

    public Long getId() { return id; }
    public String getIp() { return ip; }
    public LocalDateTime getBlockedAt() { return blockedAt; }
    public String getTriggerType() { return triggerType; }
}
