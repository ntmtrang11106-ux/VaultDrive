-- Demo only. Never replace existing logs.
IF NOT EXISTS (SELECT 1 FROM dbo.security_logs WITH (UPDLOCK, HOLDLOCK))
    INSERT INTO dbo.security_logs (ip, type, action, severity, detected_at)
    VALUES
        (N'192.0.2.11', N'Path Traversal', N'Chặn gói tin', N'NGHIÊM TRỌNG', '2026-12-21T09:14:26'),
        (N'192.0.2.12', N'SQLi', N'Chặn bởi tường lửa', N'CAO', '2026-12-23T14:32:17'),
        (N'192.0.2.13', N'XSS', N'Chặn bởi tường lửa', N'CAO', '2026-12-25T16:08:43'),
        (N'192.0.2.14', N'HTTP Flood (DDoS)', N'Giới hạn tốc độ', N'TRUNG BÌNH', '2026-12-27T20:46:04'),
        (N'192.0.2.14', N'HTTP Flood (DDoS)', N'Giới hạn tốc độ', N'TRUNG BÌNH', '2026-12-27T20:46:15'),
        (N'192.0.2.14', N'HTTP Flood (DDoS)', N'Giới hạn tốc độ', N'TRUNG BÌNH', '2026-12-27T20:46:26'),
        (N'192.0.2.14', N'HTTP Flood (DDoS)', N'Giới hạn tốc độ', N'TRUNG BÌNH', '2026-12-27T20:46:37'),
        (N'192.0.2.14', N'HTTP Flood (DDoS)', N'Giới hạn tốc độ', N'TRUNG BÌNH', '2026-12-27T20:46:48');
