package com.example.vault_drive.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.Nationalized;
import java.time.LocalDateTime;

@Entity
@Table(name = "security_logs")
public class SecurityLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 64)
    private String ip;

    @Nationalized
    @Column(nullable = false, length = 64)
    private String type;

    @Nationalized
    @Column(nullable = false, length = 128)
    private String action;

    @Nationalized
    @Column(nullable = false, length = 64)
    private String severity;

    @Column(nullable = false)
    private LocalDateTime detectedAt;

    private String adminEmail;
    public String getAdminEmail() { return adminEmail; }
    public void setAdminEmail(String adminEmail) { this.adminEmail = adminEmail; }

    public SecurityLog() {}

    public SecurityLog(String ip, String type, String action, String severity) {
        this.ip = ip;
        this.type = type;
        this.action = action;
        this.severity = severity;
        this.detectedAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getIp() { return ip; }
    public void setIp(String ip) { this.ip = ip; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public String getAction() { return action; }
    public void setAction(String action) { this.action = action; }
    public String getSeverity() { return severity; }
    public void setSeverity(String severity) { this.severity = severity; }
    public LocalDateTime getDetectedAt() { return detectedAt; }
    public void setDetectedAt(LocalDateTime detectedAt) { this.detectedAt = detectedAt; }
}
