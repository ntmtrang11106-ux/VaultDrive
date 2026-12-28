package com.example.vault_drive.service;

import com.example.vault_drive.entity.IpBlock;
import com.example.vault_drive.entity.SecurityLog;
import com.example.vault_drive.repository.IpBlockRepository;
import com.example.vault_drive.repository.SecurityLogRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import java.util.List;
import java.util.Set;

@Service
public class IpBlockService {
    private static final String RESET = "IP_UNBLOCKED";
    private static final Set<String> WINDOW_EVENTS = Set.of("SQLi", "XSS", "Path Traversal", RESET);
    private final IpBlockRepository blocks;
    private final SecurityLogRepository logs;
    private final TransactionTemplate tx;

    public IpBlockService(IpBlockRepository blocks, SecurityLogRepository logs, TransactionTemplate tx) {
        this.blocks = blocks;
        this.logs = logs;
        this.tx = tx;
    }

    public boolean isBlocked(String ip) { return blocks.existsByIp(ip); }
    public List<IpBlock> active() { return blocks.findAllByOrderByIdDesc(); }

    // Serialize decisions through commit in the single backend instance used by Compose.
    public synchronized SecurityLog record(SecurityLog event) {
        return tx.execute(status -> {
            String ip = event.getIp();
            if (WINDOW_EVENTS.contains(event.getType()) && !RESET.equals(event.getType()) && !isBlocked(ip)) {
                var previous = logs.findTop4ByIpAndTypeInAndDetectedAtAfterOrderByIdDesc(
                        ip, WINDOW_EVENTS, event.getDetectedAt().minusMinutes(10));
                if (previous.size() == 4 && previous.stream().noneMatch(e -> RESET.equals(e.getType()))) {
                    blocks.save(new IpBlock(event));
                    event.setAction("Khóa IP đến khi admin gỡ");
                }
            }
            return logs.save(event);
        });
    }

    public synchronized boolean unblock(long id, String admin) {
        return Boolean.TRUE.equals(tx.execute(status -> {
            var found = blocks.findById(id);
            if (found.isEmpty()) return false;
            var block = found.get();
            var audit = new SecurityLog(block.getIp(), RESET, "Admin gỡ chặn IP", "THÔNG TIN");
            audit.setAdminEmail(admin);
            logs.save(audit);
            blocks.delete(block);
            return true;
        }));
    }
}
