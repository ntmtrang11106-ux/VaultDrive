package com.example.vault_drive.controller;

import com.example.vault_drive.repository.UserRepository;
import com.example.vault_drive.service.IpBlockService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.security.Principal;

@RestController
@RequestMapping("/api/admin/blocked-ips")
public class IpBlockController {
    private final IpBlockService blocks;
    private final UserRepository users;

    public IpBlockController(IpBlockService blocks, UserRepository users) {
        this.blocks = blocks;
        this.users = users;
    }

    private boolean isAdmin(Principal principal) {
        return principal != null && users.findByEmail(principal.getName())
                .filter(user -> "ROLE_ADMIN".equals(user.getRole())).isPresent();
    }

    @GetMapping
    public ResponseEntity<?> list(Principal principal) {
        if (!isAdmin(principal)) return ResponseEntity.status(403).build();
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore()).body(blocks.active());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> unblock(@PathVariable long id, Principal principal) {
        if (!isAdmin(principal)) return ResponseEntity.status(403).build();
        if (!blocks.unblock(id, principal.getName())) return ResponseEntity.notFound().build();
        return ResponseEntity.noContent().build();
    }
}
