package com.example.vault_drive.repository;

import com.example.vault_drive.entity.IpBlock;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface IpBlockRepository extends JpaRepository<IpBlock, Long> {
    boolean existsByIp(String ip);
    List<IpBlock> findAllByOrderByIdDesc();
}
