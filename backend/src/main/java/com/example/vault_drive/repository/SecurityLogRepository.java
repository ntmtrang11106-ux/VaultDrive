package com.example.vault_drive.repository;

import com.example.vault_drive.entity.SecurityLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

@Repository
public interface SecurityLogRepository extends JpaRepository<SecurityLog, Long> {
    List<SecurityLog> findTop4ByIpAndTypeInAndDetectedAtAfterOrderByIdDesc(
            String ip, Set<String> types, LocalDateTime cutoff);
}
