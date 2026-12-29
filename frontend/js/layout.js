(function () {
  const isLiveServer =
    window.location.port === "5500" || window.location.port === "5501";
  const LOCAL_BACKEND = "http://localhost:8080";
  window.API_BASE = isLiveServer ? LOCAL_BACKEND : "";
  if (isLiveServer && !window.__fetchIntercepted) {
    window.__fetchIntercepted = true;
    const originalFetch = window.fetch;
    window.fetch = function (url, options) {
      if (typeof url === "string" && url.startsWith("/api/")) {
        url = LOCAL_BACKEND + url;
      }
      return originalFetch(url, options);
    };
  }
})();
// frontend/js/layout.js
// Mục đích: Tải file layout.html (chứa HTML của Sidebar & Header) và chèn vào trang hiện tại.
//           Sau khi chèn xong, khởi tạo các sự kiện tương tác cho Sidebar & Header.
//
// Cách hoạt động:
//   1. Dùng fetch() để GET layout.html (file HTML thuần, không có <html>/<body>)
//   2. Parse HTML → tìm phần tử <aside> (Sidebar) và <header> (Header)
//   3. Thay thế các placeholder <div id="sidebar-container"> và <div id="header-container">
//   4. Gắn event listeners cho thông báo, dropdown upload, profile...
//   5. Gọi window.initDashboardUI() (được định nghĩa trong dashboard.js) để load dữ liệu

// ================================================================
// HÀM KHỞI TẠO SỰ KIỆN (chạy sau khi HTML layout đã được chèn vào trang)
// ================================================================
function initLayoutEvents() {
  // --- LẤY THAM CHIẾU ĐẾN CÁC PHẦN TỬ THÔNG BÁO ---
  const notifBtn = document.getElementById("notificationBtn"); // Nút chuông
  const notifDropdown = document.getElementById("notificationDropdown"); // Dropdown thông báo

  if (notifBtn && notifDropdown) {
    // Khi click vào chuông → toggle (hiện/ẩn) dropdown thông báo
    notifBtn.addEventListener("click", function (e) {
      notifDropdown.classList.toggle("show"); // CSS: .show { display: flex }
      e.stopPropagation(); // Ngăn event lan ra document (tránh đóng ngay lập tức)
    });

    // Click BÊN TRONG dropdown → KHÔNG đóng dropdown
    notifDropdown.addEventListener("click", function (e) {
      e.stopPropagation(); // Click bên trong bảng không làm đóng bảng
    });

    // Click BÊN NGOÀI dropdown → đóng dropdown
    document.addEventListener("click", function () {
      notifDropdown.classList.remove("show"); // Click ra ngoài sẽ đóng
    });

    // --- CHỨC NĂNG "ĐÁNH DẤU ĐÃ ĐỌC" ---
    const markReadBtn = notifDropdown.querySelector(".mark-read");
    if (markReadBtn) {
      // async: Hàm bất đồng bộ vì cần gọi API
      markReadBtn.addEventListener("click", async function (e) {
        e.preventDefault(); // Ngăn thẻ <a> nhảy lên đầu trang (#)

        try {
          // Lấy tất cả phần tử thông báo chưa đọc (class .unread)
          const unreadItems =
            notifDropdown.querySelectorAll(".notif-item.unread");

          // Tạo mảng các Promise API PATCH cho từng thông báo chưa đọc
          const promises = Array.from(unreadItems).map((item) => {
            const id = item.dataset.id; // Lấy ID từ attribute data-id
            if (id) {
              // Gọi API PATCH /notifications/{id}/read để đánh dấu đã đọc
              return fetchWithAuth(`/notifications/${id}/read`, {
                method: "PATCH",
              });
            }
          });

          // Chờ TẤT CẢ API calls hoàn thành cùng lúc (song song)
          await Promise.all(promises);

          // Cập nhật UI sau khi API thành công:
          unreadItems.forEach((item) => {
            item.classList.remove("unread"); // Xóa style "chưa đọc"
            const dot = item.querySelector(".unread-dot");
            if (dot) dot.remove();
          });
          const indicator = notifBtn.querySelector(".indicator");
          if (indicator) indicator.style.display = "none"; // Ẩn badge số ở chuông
          const badge = notifDropdown.querySelector(".notif-badge");
          if (badge) badge.style.display = "none"; // Ẩn badge số trong dropdown
        } catch (error) {
          console.error("Lỗi đánh dấu đã đọc", error);
        }
      });
    }
  }

  // --- CHỨC NĂNG ĐĂNG XUẤT ---
  const logoutBtn = document.getElementById("logoutBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      // Xóa toàn bộ token và thông tin phiên làm việc
      localStorage.removeItem("jwt_token");
      localStorage.removeItem("user_email");
      localStorage.removeItem("user_role");
      localStorage.removeItem("user_fullname");
      localStorage.removeItem("mock_user_profile");
      window.location.href = "login.html";
    });
  }

  // --- ĐỒNG BỘ TRẠNG THÁI PHIÊN GIỮA CÁC TAB (Cross-Tab Synchronization) ---
  window.addEventListener("storage", function (e) {
    // 1. Nếu một tab khác vừa bấm Đăng xuất -> tab này cũng chuyển về login ngay lập tức
    if (e.key === "jwt_token" && !e.newValue) {
      window.location.href = "login.html";
    }
    // 2. Nếu một tab khác đổi tài khoản -> tab này tải lại để cập nhật đồng bộ
    else if (e.key === "jwt_token" && e.newValue && e.newValue !== e.oldValue) {
      window.location.reload();
    }
  });

  // --- CHỨC NĂNG MỞ / ĐÓNG SIDEBAR TRÊN MOBILE ---
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");
  const sidebarEl = document.querySelector(".sidebar");
  const sidebarOverlay = document.getElementById("sidebarOverlay");
  const mobileSidebarClose = document.getElementById("mobileSidebarClose");

  function openMobileSidebar() {
    if (sidebarEl) sidebarEl.classList.add("mobile-open");
    if (sidebarOverlay) sidebarOverlay.classList.add("active");
    document.body.classList.add("sidebar-mobile-active");
  }

  function closeMobileSidebar() {
    if (sidebarEl) sidebarEl.classList.remove("mobile-open");
    if (sidebarOverlay) sidebarOverlay.classList.remove("active");
    document.body.classList.remove("sidebar-mobile-active");
  }

  if (mobileMenuBtn) {
    mobileMenuBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      openMobileSidebar();
    });
  }

  if (mobileSidebarClose) {
    mobileSidebarClose.addEventListener("click", function (e) {
      e.stopPropagation();
      closeMobileSidebar();
    });
  }

  if (sidebarOverlay) {
    sidebarOverlay.addEventListener("click", function () {
      closeMobileSidebar();
    });
  }

  // Tự động đóng sidebar khi người dùng chọn một mục trong menu trên mobile
  document
    .querySelectorAll("#main-nav-menu .nav-item")
    .forEach(function (item) {
      item.addEventListener("click", function () {
        if (window.innerWidth <= 768) {
          closeMobileSidebar();
        }
      });
    });

  // --- CHỨC NĂNG RESIZE SIDEBAR & CON TRỎ CHUỘT MÀU ĐEN ---
  const sidebar = document.querySelector(".sidebar");
  const resizer = document.getElementById("sidebarResizer");

  if (sidebar && resizer) {
    let isResizing = false;
    const minWidth = 290;

    // SVG icon con trỏ chuột màu đen (mũi tên 2 chiều ngang)
    const blackCursor = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 256 256'><path fill='black' d='M205.66,122.34l-32-32a8,8,0,0,0-11.32,11.32L184.69,124H71.31l22.35-22.34a8,8,0,0,0-11.32-11.32l-32,32a8,8,0,0,0,0,11.32l32,32a8,8,0,0,0,11.32-11.32L71.31,132H184.69l-22.35,22.34a8,8,0,0,0,11.32,11.32l32-32A8,8,0,0,0,205.66,122.34Z'></path></svg>") 12 12, col-resize`;

    // Đặt con trỏ chuột màu đen khi hover vào thanh kéo
    resizer.style.cursor = blackCursor;

    resizer.addEventListener("mousedown", function (e) {
      e.preventDefault();
      isResizing = true;
      resizer.classList.add("active");
      document.body.style.cursor = blackCursor; // Giữ con trỏ đen khi kéo ra ngoài
    });

    document.addEventListener("mousemove", function (e) {
      if (!isResizing) return;
      let newWidth = e.clientX;
      if (newWidth < minWidth) newWidth = minWidth;
      sidebar.style.width = newWidth + "px";
    });

    document.addEventListener("mouseup", function () {
      if (isResizing) {
        isResizing = false;
        resizer.classList.remove("active");
        document.body.style.cursor = ""; // Trả lại con trỏ bình thường
      }
    });
  }

  // --- VẼ THANH TIẾN TRÌNH BỘ NHỚ TRONG LAYOUT.JS ---
  window.renderStorageInfo = async function () {
    const storageValue = document.querySelector(".storage-value");
    const progressFill = document.querySelector(".progress-fill");
    const storageRemaining = document.querySelector(".storage-remaining");

    if (!storageValue || !progressFill || !storageRemaining) return;

    let data = null;
    try {
      // Gọi API thực tế (nếu hàm fetchWithAuth có sẵn từ dashboard.js)
      if (typeof window.fetchWithAuth === "function") {
        const response = await window.fetchWithAuth("/dashboard/storage");
        if (response && response.ok) {
          data = await response.json();
        }
      }
    } catch (error) {
      console.warn("API lỗi, dùng dữ liệu ảo cho Storage.");
    }

    // Nếu không có data, dùng dữ liệu ảo (Mock Data)
    const usedBytes = data ? data.usedBytes : 38.4 * 1024 * 1024 * 1024;
    const maxBytes = data ? data.maxBytes : 100 * 1024 * 1024 * 1024;

    // Dùng hàm formatSizeGlobal nếu có, không thì tự format đơn giản
    let usedStr, maxStr, remainingStr;
    const format = (bytes) => {
      if (typeof window.formatSizeGlobal === "function")
        return window.formatSizeGlobal(bytes);
      return (
        (bytes / (1024 * 1024 * 1024)).toFixed(1).replace(".", ",") + " GB"
      );
    };

    usedStr = format(usedBytes);
    maxStr = format(maxBytes);
    const remainingBytes = Math.max(0, maxBytes - usedBytes);
    remainingStr = format(remainingBytes);

    let percent = 0;
    if (maxBytes > 0) {
      percent = (usedBytes / maxBytes) * 100;
      // Đảm bảo không vượt quá 100%
      percent = Math.min(100, percent);
      // Nếu có dùng dung lượng mà tỷ lệ quá bé (< 1%), ép lên 1% để thấy tia hy vọng màu xanh
      if (percent < 1 && usedBytes > 0) percent = 1;
    }

    storageValue.textContent = `${usedStr} / ${maxStr}`;
    progressFill.style.width = `${percent}%`;
    storageRemaining.textContent = `${remainingStr} còn lại`;
  };

  // Thực thi hàm vẽ storage ngay khi layout load xong
  if (typeof window.renderStorageInfo === "function")
    window.renderStorageInfo();

  // Đọc thông tin user từ localStorage / backend và cập nhật lên Sidebar & Header
  window.renderUserInfo = async function renderUserInfo() {
    const userNameEl = document.getElementById("userName");
    const userEmailEl = document.getElementById("userEmail");
    const userAvatarEl = document.getElementById("userAvatar");

    const savedProfileStr = localStorage.getItem("mock_user_profile");
    const savedFullName = localStorage.getItem("user_fullname");
    const fallbackEmail =
      localStorage.getItem("user_email") || "nguoidung@congty.vn";
    let fullName = savedFullName || "Người dùng";
    let email = fallbackEmail;

    if (savedProfileStr) {
      try {
        const profile = JSON.parse(savedProfileStr);
        fullName = profile.fullName || savedFullName || fullName;
        email = profile.email || email;
      } catch (e) {}
    } else if (!savedFullName) {
      fullName = email.split("@")[0];
    }

    const applyUI = (name, mail) => {
      const initials =
        (name.includes(" ")
          ? name
              .split(" ")
              .filter(Boolean)
              .map((w) => w[0])
              .join("")
              .slice(0, 2)
          : name.substring(0, 2)
        ).toUpperCase() || "U";

      if (userNameEl) userNameEl.textContent = name;
      if (userEmailEl) userEmailEl.textContent = mail;
      if (userAvatarEl) userAvatarEl.textContent = initials;

      // Cập nhật Header Admin nếu có
      const topNameEl = document.getElementById("adminTopName");
      const dropNameEl = document.getElementById("adminDropdownName");
      const topAvatarEl = document.getElementById("adminTopAvatar");
      const dropAvatarEl = document.getElementById("adminDropdownAvatar");
      if (topNameEl) topNameEl.textContent = name;
      if (dropNameEl) dropNameEl.textContent = "Quản trị viên (" + name + ")";
      if (topAvatarEl) topAvatarEl.textContent = initials;
      if (dropAvatarEl) dropAvatarEl.textContent = initials;
    };

    // 1. Áp dụng ngay thông tin đang có trong bộ nhớ
    applyUI(fullName, email);

    // 2. Tự động đồng bộ với Backend API /users/me để lấy Họ và tên thật mới nhất
    const token = localStorage.getItem("jwt_token");
    if (token) {
      try {
        let res = null;
        if (typeof window.fetchWithAuth === "function") {
          res = await window.fetchWithAuth("/users/me");
        } else {
          res = await fetch("/api/users/me", {
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
          });
        }
        if (res && res.ok) {
          const uData = await res.json();
          if (uData && uData.fullName) {
            localStorage.setItem("user_fullname", uData.fullName);
            const curProfile = JSON.parse(
              localStorage.getItem("mock_user_profile") || "{}",
            );
            localStorage.setItem(
              "mock_user_profile",
              JSON.stringify({ ...curProfile, ...uData }),
            );
            applyUI(uData.fullName, uData.email || email);
          }
        }
      } catch (err) {
        // Bỏ qua lỗi kết nối
      }
    }
  };

  window.renderUserInfo();

  // --- CHỨC NĂNG TÌM KIẾM FILE & FOLDER (Search Bar) ---
  const searchInput =
    document.getElementById("searchInput") ||
    document.querySelector(".search-bar input");
  if (searchInput) {
    let searchDebounceTimer = null;

    searchInput.addEventListener("input", function (e) {
      // Khi đang ở tab Cài đặt hoặc Thùng rác, không kích hoạt tìm kiếm file
      if (
        window.currentViewType === "settings" ||
        window.currentViewType === "trash"
      ) {
        return;
      }

      clearTimeout(searchDebounceTimer);
      const query = e.target.value.trim();

      searchDebounceTimer = setTimeout(async () => {
        if (!query) {
          window.isSearching = false;
          window.lastSearchResults = null;
          if (typeof loadDashboardData === "function") {
            loadDashboardData(window.currentViewType || "home");
          }
          return;
        }

        try {
          window.isSearching = true;
          const res = await fetchWithAuth(
            `/files/search?q=${encodeURIComponent(query)}`,
          );
          if (res?.status === 403) {
            const detail = await res.json().catch(() => ({}));
            const breadcrumb = document.getElementById("breadcrumb-container");
            if (breadcrumb)
              breadcrumb.textContent =
                detail?.error ||
                detail?.message ||
                "Yêu cầu tìm kiếm bị từ chối (403).";
            return;
          }
          if (res && res.ok) {
            const data = await res.json();
            const folders = data.folders || [];
            const files = data.files || [];
            window.lastSearchResults = { folders, files };

            // Ẩn các view đặc thù nếu đang mở
            const trashContainer = document.getElementById(
              "trash-view-container",
            );
            if (trashContainer) trashContainer.style.display = "none";
            const settingsContainer = document.getElementById(
              "settings-view-container",
            );
            if (settingsContainer) settingsContainer.style.display = "none";

            const contentScroll = document.querySelector(".content-scroll");
            if (contentScroll) {
              const heroBanner = contentScroll.querySelector(
                ".shared-hero-banner",
              );
              if (heroBanner) heroBanner.style.display = "none";

              const sharedTitles = contentScroll.querySelectorAll(
                ".shared-folder-title, .shared-file-title",
              );
              sharedTitles.forEach((t) => t.remove());

              const sectionTitles =
                contentScroll.querySelectorAll(".section-title");
              sectionTitles.forEach((t) => (t.style.display = "block"));

              const gridFolders = contentScroll.querySelector(".grid-folders");
              if (gridFolders) gridFolders.style.display = "grid";

              const gridFiles = contentScroll.querySelector(".grid-files");
              if (gridFiles) gridFiles.style.display = "";
            }

            // Giữ nguyên Breadcrumb vị trí hiện tại, không hiển thị dòng "Kết quả tìm kiếm cho: ..."
            if (typeof updateBreadcrumbUI === "function") {
              updateBreadcrumbUI();
            }

            // Render kết quả tìm kiếm
            if (typeof renderFolders === "function") renderFolders(folders);
            if (typeof renderFiles === "function") renderFiles(files);
          }
        } catch (err) {
          console.error("Lỗi khi tìm kiếm:", err);
        }
      }, 300);
    });

    searchInput.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        searchInput.value = "";
        window.isSearching = false;
        window.lastSearchResults = null;
        searchInput.blur();
        if (typeof loadDashboardData === "function") {
          loadDashboardData(window.currentViewType || "home");
        }
      }
    });

    const searchBar = document.querySelector(".search-bar");
    if (searchBar) {
      searchBar.addEventListener("click", function () {
        searchInput.focus();
      });
    }
  }

  // Nếu dashboard.js đã load xong và có hàm initDashboardUI, gọi luôn
  // (Trường hợp layout.js chạy xong TRƯỚC khi dashboard.js xong thì không cần)
  if (typeof window.initDashboardUI === "function") {
    window.initDashboardUI();
  }
}

// ================================================================
// TẢI VÀ CHÈN LAYOUT HTML VÀO TRANG (Bỏ qua nếu đang mở xem trước riêng biệt)
// ================================================================
const layoutUrlParams = new URLSearchParams(window.location.search);
const isPreviewLayoutMode =
  !!(
    layoutUrlParams.get("token") ||
    layoutUrlParams.get("shareToken") ||
    layoutUrlParams.get("fileId") ||
    layoutUrlParams.get("previewFileId")
  ) || document.documentElement.classList.contains("preview-only-mode");

if (!isPreviewLayoutMode) {
  fetch("layout.html?v=" + Date.now()) // Thêm timestamp chống cache triệt để
    .then((response) => {
      // Kiểm tra HTTP status (200 OK, 404 Not Found, ...)
      if (!response.ok) throw new Error("Không thể tải file layout.html");
      return response.text(); // Chuyển response body thành chuỗi HTML
    })
    .then((html) => {
      // 1. Tạo một container ảo (không hiển thị) để parse HTML tải về
      //    Dùng div ảo thay vì DOMParser để dễ dàng querySelector
      const tempDiv = document.createElement("div");
      tempDiv.innerHTML = html; // Trình duyệt parse HTML string → DOM nodes

      // 2. Tìm các phần tử cần thiết bên trong file layout.html đã parse
      const sidebarElement = tempDiv.querySelector(".sidebar"); // <aside class="sidebar">
      const headerElement = tempDiv.querySelector(".top-header"); // <header class="top-header">

      // 3. Tìm các placeholder đang chờ trên trang (dashboard.html)
      const sidebarContainer = document.getElementById("sidebar-container"); // <div id="sidebar-container">
      const headerContainer = document.getElementById("header-container"); // <div id="header-container">

      // 4. Lắp ráp: Thay thế placeholder bằng phần tử thật từ layout.html
      //    replaceWith() → thay toàn bộ node placeholder bằng sidebar/header thật
      if (sidebarContainer && sidebarElement) {
        sidebarContainer.replaceWith(sidebarElement);
      }

      if (headerContainer && headerElement) {
        headerContainer.replaceWith(headerElement);
      }

      // Đưa lớp phủ overlay vào body nếu có trong template
      const overlayElement = tempDiv.querySelector(".sidebar-overlay");
      if (overlayElement && !document.getElementById("sidebarOverlay")) {
        document.body.appendChild(overlayElement);
      }

      // Đảm bảo nếu đang là Admin thì hiển thị ngay lập tức Avatar Admin trên Header
      const currentRole = localStorage.getItem("user_role");
      const isSocUrl = window.location.search.includes("tab=soc");
      if (
        currentRole === "ROLE_ADMIN" ||
        isSocUrl ||
        document.body.classList.contains("admin-mode")
      ) {
        document.body.classList.add("admin-mode");
        const adminLogo = document.getElementById("adminLogoArea");
        if (adminLogo)
          adminLogo.style.setProperty("display", "flex", "important");
        const topProfile = document.getElementById("adminTopProfile");
        if (topProfile)
          topProfile.style.setProperty("display", "inline-flex", "important");
      }

      // 5. Sau khi DOM đã có Sidebar & Header thật, khởi tạo các sự kiện tương tác
      initLayoutEvents();
    })
    .catch((err) => {
      console.error("Lỗi tải layout:", err);
    });
}

// ================================================================
// CỬA SỔ XỬ LÝ YÊU CẦU QUYỀN TRUY CẬP (ĐỒNG Ý / TỪ CHỐI)
// ================================================================
async function openAccessRequestDecisionModal(notif) {
  if (!notif) return;
  const content = notif.content || notif.message || "";
  const safeEscape = (s) =>
    typeof escapeHtml === "function"
      ? escapeHtml(s)
      : String(s || "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");

  // 1. Trích xuất email người yêu cầu
  let senderEmail = notif.senderEmail;
  if (!senderEmail) {
    const emailMatch = content.match(
      /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/,
    );
    senderEmail = emailMatch ? emailMatch[1] : "Người dùng";
  }

  // 2. Trích xuất tên tệp/thư mục
  const quoteMatch = content.match(/['"‘“]([^'"’“”]+)['"’”]/);
  const targetName = quoteMatch ? quoteMatch[1].trim() : "Mục dữ liệu";
  const isFolder = content.toLowerCase().includes("thư mục");

  // 3. Quyền yêu cầu
  const isEdit = content.toLowerCase().includes("chỉnh sửa");
  const permissionCode = isEdit ? "EDIT" : "VIEW";
  const permissionLabel = isEdit ? "Người chỉnh sửa" : "Người xem";

  // 4. Lời nhắn (nếu có)
  const msgMatch = content.match(/Lời nhắn:\s*["“']?([^"”']+)["”']?/i);
  const userMessage = msgMatch ? msgMatch[1].trim() : "";

  // 5. Kiểm tra xem thông báo này đã được phê duyệt hay từ chối trước đó chưa
  let decision = null;
  const storageKey1 = notif.id ? "notif_decision_" + notif.id : null;
  const storageKey2 = "notif_decision_" + senderEmail + "_" + targetName;
  if (storageKey1) {
    try {
      const raw = localStorage.getItem(storageKey1);
      if (raw) decision = JSON.parse(raw);
    } catch (_) {}
  }
  if (!decision && storageKey2) {
    try {
      const raw = localStorage.getItem(storageKey2);
      if (raw) decision = JSON.parse(raw);
    } catch (_) {}
  }

  // Nếu chưa có trong localStorage, kiểm tra trực tiếp database xem mục này đã từng được cấp quyền cho người xin chưa
  if (!decision) {
    try {
      const allItems = isFolder
        ? [
            ...(window.currentLoadedData?.folders || []),
            ...(window.currentLoadedData?.subfolders || []),
          ]
        : [...(window.currentLoadedData?.files || [])];
      let matched = allItems.find((item) => {
        const name = item.fileName || item.name || item.folderName;
        return name && name.trim().toLowerCase() === targetName.toLowerCase();
      });
      const tId = matched
        ? matched.fileId || matched.id || matched.folderId
        : null;
      if (tId) {
        const chkRes = await fetchWithAuth(
          isFolder
            ? `/shares/users?folderId=${tId}`
            : `/shares/users?fileId=${tId}`,
        );
        if (chkRes && chkRes.ok) {
          const users = await chkRes.json();
          if (Array.isArray(users)) {
            const existingShare = users.find(
              (u) =>
                u.recipientEmail &&
                u.recipientEmail.toLowerCase() === senderEmail.toLowerCase(),
            );
            if (existingShare) {
              decision = {
                status: "APPROVED",
                permission:
                  existingShare.permission === "EDIT"
                    ? "Người chỉnh sửa"
                    : "Người xem",
                targetName,
                senderEmail,
              };
              if (storageKey1)
                localStorage.setItem(storageKey1, JSON.stringify(decision));
              localStorage.setItem(storageKey2, JSON.stringify(decision));
            }
          }
        }
      }
    } catch (_) {}
  }

  const isApproved = decision && decision.status === "APPROVED";
  const isRejected = decision && decision.status === "REJECTED";
  const isResolved = isApproved || isRejected;

  // 6. Tạo/lấy DOM modal
  let overlay = document.getElementById("accessRequestDecisionModal");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "accessRequestDecisionModal";
    overlay.className = "access-decision-overlay";
    document.body.appendChild(overlay);
  }

  const fileIcon = isFolder
    ? "ph-folder"
    : targetName.endsWith(".pdf")
      ? "ph-file-pdf"
      : "ph-file-text";

  overlay.innerHTML = `
    <div class="access-decision-modal">
      <div class="access-decision-header">
        <div class="access-decision-header-left">
          <div class="access-decision-icon">
            <i class="ph-bold ${isResolved ? (isApproved ? "ph-check-circle" : "ph-x-circle") : "ph-user-plus"}"></i>
          </div>
          <h3 class="access-decision-title">Yêu cầu quyền truy cập</h3>
        </div>
        <button class="access-decision-close" id="btnDecisionClose" title="Đóng">
          <i class="ph ph-x"></i>
        </button>
      </div>

      <div class="access-decision-body">
        <div class="decision-info-card">
          <div class="decision-row">
            <span class="decision-row-label">Người yêu cầu:</span>
            <span class="decision-row-val">
              <i class="ph-fill ph-user-circle" style="color: #0b57d0; font-size: 16px;"></i>
              ${safeEscape(senderEmail)}
            </span>
          </div>
          <div class="decision-row">
            <span class="decision-row-label">${isFolder ? "Thư mục:" : "Tệp tin:"}</span>
            <span class="decision-row-val">
              <i class="ph-fill ${fileIcon}" style="color: ${isFolder ? "#f59e0b" : "#3b82f6"}; font-size: 16px;"></i>
              ${safeEscape(targetName)}
            </span>
          </div>
          <div class="decision-row">
            <span class="decision-row-label">Quyền xin cấp:</span>
            <span class="decision-role-badge ${isEdit ? "role-editor" : "role-viewer"}">
              ${permissionLabel}
            </span>
          </div>
        </div>

        ${
          userMessage
            ? `
          <div class="decision-message-block">
            <strong>Lời nhắn:</strong> "${safeEscape(userMessage)}"
          </div>
        `
            : ""
        }

        ${
          isResolved
            ? isApproved
              ? `
            <div class="decision-resolved-box resolved-approved">
              <i class="ph-bold ph-check-circle" style="font-size: 24px; color: #16a34a; flex-shrink: 0; margin-top: 1px;"></i>
              <div>
                <div style="font-weight: 600; color: #15803d; font-size: 14.5px;">Đã chấp thuận yêu cầu</div>
                <div style="font-size: 13px; color: #166534; margin-top: 2px;">
                  Bạn đã đồng ý và cấp quyền <strong>${permissionLabel}</strong> cho <strong>${safeEscape(senderEmail)}</strong>.
                </div>
              </div>
            </div>
          `
              : `
            <div class="decision-resolved-box resolved-rejected">
              <i class="ph-bold ph-x-circle" style="font-size: 24px; color: #dc2626; flex-shrink: 0; margin-top: 1px;"></i>
              <div>
                <div style="font-weight: 600; color: #b91c1c; font-size: 14.5px;">Đã từ chối yêu cầu</div>
                <div style="font-size: 13px; color: #991b1b; margin-top: 2px;">
                  Bạn đã từ chối yêu cầu cấp quyền truy cập mục này cho <strong>${safeEscape(senderEmail)}</strong>.
                </div>
              </div>
            </div>
          `
            : `
          <p class="decision-question">
            Bạn có đồng ý cấp quyền <strong>${permissionLabel}</strong> cho <strong>${safeEscape(senderEmail)}</strong> không?
          </p>
        `
        }

        <div id="decisionStatusAlert" style="display: none;"></div>
      </div>

      <div class="access-decision-footer">
        ${
          isResolved
            ? `
          <button type="button" class="btn-decision-done" id="btnDecisionDone">
            Đóng
          </button>
        `
            : `
          <button type="button" class="btn-decision-reject" id="btnDecisionReject">
            <i class="ph-bold ph-x"></i> Từ chối
          </button>
          <button type="button" class="btn-decision-approve" id="btnDecisionApprove">
            <i class="ph-bold ph-check"></i> Đồng ý
          </button>
        `
        }
      </div>
    </div>
  `;

  overlay.style.display = "flex";

  const closeModal = () => {
    overlay.style.display = "none";
  };

  const closeBtn = overlay.querySelector("#btnDecisionClose");
  if (closeBtn) closeBtn.onclick = closeModal;
  const doneBtn = overlay.querySelector("#btnDecisionDone");
  if (doneBtn) doneBtn.onclick = closeModal;
  overlay.onclick = (e) => {
    if (e.target === overlay) closeModal();
  };

  const btnApprove = overlay.querySelector("#btnDecisionApprove");
  const btnReject = overlay.querySelector("#btnDecisionReject");
  const alertEl = overlay.querySelector("#decisionStatusAlert");

  // Xử lý khi bấm ĐỒNG Ý
  if (btnApprove) {
    btnApprove.onclick = async () => {
      btnApprove.disabled = true;
      btnReject.disabled = true;
      btnApprove.innerHTML =
        '<i class="ph ph-spinner ph-spin"></i> Đang xử lý...';

      try {
        // Tìm ID tệp tin hoặc thư mục
        let targetId = null;
        const allItems = isFolder
          ? [
              ...(window.currentLoadedData?.folders || []),
              ...(window.currentLoadedData?.subfolders || []),
              ...(window.mockData?.folders || []),
            ]
          : [
              ...(window.currentLoadedData?.files || []),
              ...(window.mockData?.files || []),
            ];

        let matched = allItems.find((item) => {
          const name = item.fileName || item.name || item.folderName;
          return name && name.trim().toLowerCase() === targetName.toLowerCase();
        });
        if (matched) {
          targetId = matched.fileId || matched.id || matched.folderId;
        }

        // Nếu chưa thấy trong cache, tìm qua API
        if (!targetId) {
          try {
            const searchRes = await fetchWithAuth(
              `/files/search?q=${encodeURIComponent(targetName)}`,
            );
            if (searchRes && searchRes.ok) {
              const sData = await searchRes.json();
              const list = isFolder ? sData.folders || [] : sData.files || [];
              const found = list.find(
                (item) =>
                  (item.fileName || item.name || "").trim().toLowerCase() ===
                  targetName.toLowerCase(),
              );
              if (found) targetId = found.fileId || found.id || found.folderId;
            }
          } catch (_) {}
        }

        if (!targetId) {
          // Thử tìm trong /folders/root
          try {
            const rootRes = await fetchWithAuth("/folders/root");
            if (rootRes && rootRes.ok) {
              const rData = await rootRes.json();
              const list = isFolder
                ? rData.subfolders || []
                : rData.files || [];
              const found = list.find(
                (item) =>
                  (item.fileName || item.name || "").trim().toLowerCase() ===
                  targetName.toLowerCase(),
              );
              if (found) targetId = found.fileId || found.id || found.folderId;
            }
          } catch (_) {}
        }

        if (!targetId) {
          throw new Error(
            `Không tìm thấy ${isFolder ? "thư mục" : "tệp tin"} "${targetName}" trên hệ thống!`,
          );
        }

        // Gọi API cấp quyền chia sẻ (chuẩn Backend: POST /api/shares)
        const shareBody = isFolder
          ? {
              folderId: targetId,
              recipientEmail: senderEmail,
              permission: permissionCode,
            }
          : {
              fileId: targetId,
              recipientEmail: senderEmail,
              permission: permissionCode,
            };

        const shareRes = await fetchWithAuth("/shares", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(shareBody),
        });

        if (!shareRes || !shareRes.ok) {
          const err = await shareRes.json().catch(() => ({}));
          throw new Error(err.message || "Không thể cấp quyền chia sẻ!");
        }

        // Lưu trạng thái đã phê duyệt vào localStorage để lần sau click vào sẽ nhận biết ngay
        const decisionData = {
          status: "APPROVED",
          permission: permissionLabel,
          targetName: targetName,
          senderEmail: senderEmail,
          timestamp: Date.now(),
        };
        if (notif.id)
          localStorage.setItem(
            "notif_decision_" + notif.id,
            JSON.stringify(decisionData),
          );
        localStorage.setItem(
          "notif_decision_" + senderEmail + "_" + targetName,
          JSON.stringify(decisionData),
        );

        // Đánh dấu thông báo đã đọc
        if (notif.id) {
          fetchWithAuth(`/notifications/${notif.id}/read`, {
            method: "PATCH",
          }).catch(() => {});
        }

        btnApprove.innerHTML = '<i class="ph-bold ph-check"></i> Đã cấp quyền!';
        if (alertEl) {
          alertEl.style.display = "block";
          alertEl.innerHTML = `<div style="background:#f0fdf4; border:1px solid #bbf7d0; color:#15803d; padding:10px 14px; border-radius:8px; font-size:13px; margin-top:8px;">Đã chấp nhận và cấp quyền thành công cho <strong>${safeEscape(senderEmail)}</strong>!</div>`;
        }

        setTimeout(() => {
          closeModal();
          if (typeof window.fetchNotifications === "function")
            window.fetchNotifications();
          if (typeof window.loadDashboardData === "function")
            window.loadDashboardData();
        }, 1200);
      } catch (err) {
        btnApprove.disabled = false;
        btnReject.disabled = false;
        btnApprove.innerHTML = '<i class="ph-bold ph-check"></i> Đồng ý';
        if (alertEl) {
          alertEl.style.display = "block";
          alertEl.innerHTML = `<div style="background:#fef2f2; border:1px solid #fecaca; color:#b91c1c; padding:10px 14px; border-radius:8px; font-size:13px; margin-top:8px;">${safeEscape(err.message || "Lỗi khi xử lý yêu cầu!")}</div>`;
        }
      }
    };
  }

  // Xử lý khi bấm TỪ CHỐI
  if (btnReject) {
    btnReject.onclick = async () => {
      btnApprove.disabled = true;
      btnReject.disabled = true;
      btnReject.innerHTML =
        '<i class="ph ph-spinner ph-spin"></i> Đang xử lý...';

      try {
        // Gửi thông báo từ chối về tài khoản người xin
        await fetchWithAuth("/shares/reject-access-request", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            recipientEmail: senderEmail,
            itemName: `${isFolder ? "thư mục" : "tệp"} "${targetName}"`,
          }),
        }).catch(() => {});

        // Lưu trạng thái đã từ chối vào localStorage để lần sau click vào sẽ nhận biết ngay
        const decisionData = {
          status: "REJECTED",
          permission: permissionLabel,
          targetName: targetName,
          senderEmail: senderEmail,
          timestamp: Date.now(),
        };
        if (notif.id)
          localStorage.setItem(
            "notif_decision_" + notif.id,
            JSON.stringify(decisionData),
          );
        localStorage.setItem(
          "notif_decision_" + senderEmail + "_" + targetName,
          JSON.stringify(decisionData),
        );

        // Đánh dấu thông báo đã đọc
        if (notif.id) {
          fetchWithAuth(`/notifications/${notif.id}/read`, {
            method: "PATCH",
          }).catch(() => {});
        }

        btnReject.innerHTML = '<i class="ph-bold ph-x"></i> Đã từ chối';
        if (alertEl) {
          alertEl.style.display = "block";
          alertEl.innerHTML = `<div style="background:#f8fafc; border:1px solid #cbd5e1; color:#475569; padding:10px 14px; border-radius:8px; font-size:13px; margin-top:8px;">Đã từ chối yêu cầu của <strong>${safeEscape(senderEmail)}</strong>.</div>`;
        }

        setTimeout(() => {
          closeModal();
          if (typeof window.fetchNotifications === "function")
            window.fetchNotifications();
        }, 1000);
      } catch (err) {
        btnApprove.disabled = false;
        btnReject.disabled = false;
        btnReject.innerHTML = '<i class="ph-bold ph-x"></i> Từ chối';
      }
    };
  }
}
window.openAccessRequestDecisionModal = openAccessRequestDecisionModal;

// ================================================================
// HÀM MỞ XEM TỆP HOẶC THƯ MỤC TỪ THÔNG BÁO (100% Client-side & API có sẵn)
// Không cần sửa Entity / DTO hay Database
// ================================================================
async function openNotificationTarget(notif) {
  if (!notif) return;

  const content = notif.content || notif.message || "";
  const title = notif.title || "";
  let extractedName = null;

  // 1. Trích xuất tên tệp/thư mục từ nội dung hoặc tiêu đề thông báo
  // Mẫu 1: Tên nằm trong dấu ngoặc kép hoặc ngoặc đơn: "tên.ext", 'tên.ext', “tên.ext”
  const quoteMatch =
    content.match(/['"‘“]([^'"’“”]+)['"’”]/) ||
    title.match(/['"‘“]([^'"’“”]+)['"’”]/);
  if (quoteMatch && quoteMatch[1]) {
    extractedName = quoteMatch[1].trim();
  } else {
    // Mẫu 2: "... đã chia sẻ [Tên tệp] với bạn"
    const shareMatch = content.match(
      /đã chia sẻ\s+(?:tệp\s+|thư mục\s+)?(.*?)\s+với bạn/i,
    );
    if (shareMatch && shareMatch[1]) {
      extractedName = shareMatch[1].trim();
    } else {
      // Mẫu 3: "... cho [tệp|thư mục] tên.ext"
      const itemMatch = content.match(
        /(?:cho|tệp|thư mục)\s+([^\s,;]+(?:\.[a-zA-Z0-9]+)?)/i,
      );
      if (itemMatch && itemMatch[1]) {
        extractedName = itemMatch[1].trim();
      }
    }
  }

  if (!extractedName) return;

  // 2. Tìm ngay trong bộ nhớ cache frontend hiện tại (không cần gọi mạng)
  const allFiles = [
    ...(window.currentLoadedData?.files || []),
    ...(Array.isArray(window.lastSharedData) ? window.lastSharedData : []),
    ...(window.lastSharedData?.files || []),
    ...(window.mockData?.files || []),
  ];

  let matchedFile = allFiles.find((f) => {
    const name = f.fileName || f.name || f.originalName;
    return name && name.trim().toLowerCase() === extractedName.toLowerCase();
  });

  if (matchedFile && typeof window.openFilePreview === "function") {
    window.openFilePreview(matchedFile.fileId || matchedFile.id, matchedFile);
    return;
  }

  // Kiểm tra nếu là thư mục trong bộ nhớ cache
  const allFolders = [
    ...(window.currentLoadedData?.folders || []),
    ...(window.currentLoadedData?.subfolders || []),
    ...(window.lastSharedData?.folders || []),
    ...(window.mockData?.folders || []),
  ];

  let matchedFolder = allFolders.find((f) => {
    const name = f.folderName || f.name;
    return name && name.trim().toLowerCase() === extractedName.toLowerCase();
  });

  if (matchedFolder && typeof window.openFolder === "function") {
    window.openFolder(
      matchedFolder.folderId || matchedFolder.id,
      matchedFolder.folderName || matchedFolder.name,
    );
    return;
  }

  // 3. Nếu chưa có trong cache: Ưu tiên tìm trong danh sách được chia sẻ (/shares/shared-with-me)
  try {
    if (typeof fetchWithAuth === "function") {
      const shareRes = await fetchWithAuth("/shares/shared-with-me");
      if (shareRes && shareRes.ok) {
        const sharedItems = await shareRes.json();
        if (Array.isArray(sharedItems)) {
          const sFile = sharedItems.find(
            (f) =>
              f.fileId &&
              (f.fileName || "").trim().toLowerCase() ===
                extractedName.toLowerCase(),
          );
          if (sFile && typeof window.openFilePreview === "function") {
            window.openFilePreview(sFile.fileId, sFile);
            return;
          }
          const sFolder = sharedItems.find(
            (f) =>
              f.folderId &&
              (f.folderName || "").trim().toLowerCase() ===
                extractedName.toLowerCase(),
          );
          if (sFolder && typeof window.openFolder === "function") {
            window.openFolder(sFolder.folderId, sFolder.folderName);
            return;
          }
        }
      }
    }
  } catch (err) {
    console.warn("Lỗi khi tìm tệp chia sẻ:", err);
  }

  // 4. Tìm kiếm tổng quát qua API (/api/files/search)
  try {
    if (typeof fetchWithAuth === "function") {
      const res = await fetchWithAuth(
        `/files/search?q=${encodeURIComponent(extractedName)}`,
      );
      if (res && res.ok) {
        const searchData = await res.json();
        const files = searchData.files || [];
        const folders = searchData.folders || [];

        const targetFile =
          files.find(
            (f) =>
              (f.fileName || f.name || "").trim().toLowerCase() ===
              extractedName.toLowerCase(),
          ) || files[0];
        if (targetFile && typeof window.openFilePreview === "function") {
          window.openFilePreview(
            targetFile.fileId || targetFile.id,
            targetFile,
          );
          return;
        }

        const targetFolder =
          folders.find(
            (f) =>
              (f.name || f.folderName || "").trim().toLowerCase() ===
              extractedName.toLowerCase(),
          ) || folders[0];
        if (targetFolder && typeof window.openFolder === "function") {
          window.openFolder(
            targetFolder.id || targetFolder.folderId,
            targetFolder.name || targetFolder.folderName,
          );
          return;
        }
      }
    }
  } catch (err) {
    console.warn("Lỗi khi tìm kiếm tệp từ thông báo:", err);
  }

  // 5. Thử tìm trong /folders/root
  try {
    if (typeof fetchWithAuth === "function") {
      const rootRes = await fetchWithAuth("/folders/root");
      if (rootRes && rootRes.ok) {
        const rData = await rootRes.json();
        const rFiles = rData.files || [];
        const rf = rFiles.find(
          (f) =>
            (f.fileName || f.name || "").trim().toLowerCase() ===
            extractedName.toLowerCase(),
        );
        if (rf && typeof window.openFilePreview === "function") {
          window.openFilePreview(rf.fileId || rf.id, rf);
          return;
        }
      }
    }
  } catch (_) {}
}
window.openNotificationTarget = openNotificationTarget;

// ================================================================
// HÀM LẤY THÔNG BÁO TỪ BACKEND VÀ RENDER VÀO DROPDOWN
// Được gọi từ initDashboardUI() trong dashboard.js
// Gán lên window để các file khác có thể gọi: window.fetchNotifications()
// ================================================================
// Biến ghi nhớ danh sách ID thông báo đã biết để phát hiện thông báo mới theo thời gian thực
let __knownNotificationIds = null;

window.fetchNotifications = async function (isBackground = false) {
  // Lấy tham chiếu đến các phần tử UI cần cập nhật
  const notifList = document.querySelector(".notif-list"); // Container danh sách
  const indicator = document.querySelector("#notificationBtn .indicator"); // Badge số ở chuông
  const badge = document.querySelector(".notif-badge"); // Badge số trong header dropdown

  if (!notifList) return; // Sidebar chưa được chèn vào → bỏ qua

  // Cố gắng gọi API
  let notifications = [];
  try {
    const res = await fetchWithAuth("/notifications");
    if (res && res.ok) {
      notifications = await res.json();
    } else {
      throw new Error("API lỗi");
    }
  } catch (error) {
    if (!isBackground) console.error("Lỗi lấy thông báo từ Backend:", error);
    notifications = []; // Xóa dữ liệu mẫu, chỉ sử dụng dữ liệu thật
  }

  // Phát hiện thông báo mới theo thời gian thực để bắn Toast ngay lập tức
  if (Array.isArray(notifications) && notifications.length > 0) {
    if (__knownNotificationIds === null) {
      // Lần đầu tải trang: khởi tạo tập ID đã có
      __knownNotificationIds = new Set(notifications.map((n) => n.id));
    } else {
      // Các lần kiểm tra sau: tìm các thông báo mới chưa từng thấy
      const newUnreads = notifications.filter((n) => {
        const isUnread = !(n.isRead === true || n.read === true);
        return isUnread && !__knownNotificationIds.has(n.id);
      });

      newUnreads.forEach((newNotif) => {
        __knownNotificationIds.add(newNotif.id);
        // Hiệu ứng rung nhẹ chuông thông báo để báo hiệu có thông báo mới
        const bellBtn = document.getElementById("notificationBtn");
        if (bellBtn) {
          bellBtn.classList.add("bell-wiggle");
          setTimeout(() => {
            if (bellBtn) bellBtn.classList.remove("bell-wiggle");
          }, 1000);
        }
      });

      // Cập nhật tất cả ID vào Set
      notifications.forEach((n) => __knownNotificationIds.add(n.id));
    }
  } else if (__knownNotificationIds === null) {
    __knownNotificationIds = new Set();
  }

  let unreadCount = 0; // Đếm số thông báo chưa đọc

  // Xóa nội dung cũ trong danh sách (chỉ xóa các item cũ, giữ nguyên template và footer)
  const oldItems = notifList.querySelectorAll(
    ".notif-item:not(template .notif-item)",
  );
  oldItems.forEach((item) => item.remove());

  // Xóa thông báo trống nếu có
  const emptyMsg = notifList.querySelector(".empty-notif");
  if (emptyMsg) emptyMsg.remove();

  if (!notifications || notifications.length === 0) {
    const emptyDiv = document.createElement("div");
    emptyDiv.className = "empty-notif";
    emptyDiv.textContent = "Không có thông báo nào";
    // Chèn sau template
    const templateNode = document.getElementById("notif-item-template");
    if (templateNode) {
      templateNode.insertAdjacentElement("afterend", emptyDiv);
    } else {
      notifList.prepend(emptyDiv);
    }

    if (indicator) indicator.style.display = "none";
    if (badge) badge.style.display = "none";
    return;
  }

  const template = document.getElementById("notif-item-template");
  if (!template) {
    console.error("Không tìm thấy template thông báo!");
    return;
  }

  // Duyệt qua từng thông báo để tạo DOM từ template
  notifications.forEach((notif, index) => {
    // Backend Spring Boot thường trả về isRead, mock cũ trả về read
    const isUnread = !(notif.isRead === true || notif.read === true);

    if (isUnread) unreadCount++; // Đếm thông báo chưa đọc

    // Clone template ra thành 1 phần tử DOM thật
    const clone = template.content.cloneNode(true);
    const itemNode = clone.querySelector(".notif-item");

    itemNode.dataset.id = notif.id;

    // Class CSS cho item: thêm 'unread' nếu chưa đọc
    if (isUnread) {
      itemNode.classList.add("unread");
      // Thêm chấm xanh báo chưa đọc
      const dot = document.createElement("div");
      dot.className = "unread-dot";
      itemNode.appendChild(dot);
    }

    // Chọn icon phù hợp theo loại thông báo
    const iconClass =
      notif.type === "USER"
        ? "ph-user"
        : notif.type === "SUCCESS" || notif.type === "UPLOAD_COMPLETE"
          ? "ph-check-square"
          : "ph-warning";
    // Chọn màu nền icon theo loại thông báo
    const bgClass =
      notif.type === "USER"
        ? "bg-purple"
        : notif.type === "SUCCESS" || notif.type === "UPLOAD_COMPLETE"
          ? "bg-green"
          : "bg-yellow";

    const iconContainer = itemNode.querySelector(".notif-icon");
    if (iconContainer) {
      iconContainer.classList.add(bgClass);
      const iTag = iconContainer.querySelector("i");
      if (iTag) iTag.className = `ph-fill ${iconClass}`;
    }

    // Điền text
    itemNode.querySelector(".notif-title").textContent =
      notif.title || "Thông báo";
    let descText = notif.content || notif.message || "";
    descText = descText.replace(/^.*?\(([^)]+@[^)]+)\)/, "$1");
    const senderMail =
      notif.senderEmail || (notif.sender && notif.sender.email);
    if (senderMail) {
      if (descText.includes("đã chia sẻ")) {
        descText = descText.replace(
          /^.*?\s+đã chia sẻ/,
          `${senderMail} đã chia sẻ`,
        );
      } else if (descText.includes("yêu cầu quyền")) {
        descText = descText.replace(
          /^.*?\s+yêu cầu quyền/,
          `${senderMail} yêu cầu quyền`,
        );
      } else if (descText.includes("đã từ chối")) {
        descText = descText.replace(
          /^.*?\s+đã từ chối/,
          `${senderMail} đã từ chối`,
        );
      }
    }
    itemNode.querySelector(".notif-desc").textContent = descText;
    const formatTimeFn =
      window.formatSmartDate ||
      (typeof formatSmartDate === "function" ? formatSmartDate : null);
    itemNode.querySelector(".notif-time").textContent = formatTimeFn
      ? formatTimeFn(notif.createdAt)
      : notif.createdAt || "Vừa xong";

    // 1. Phân loại loại thông báo
    const notifTitle = (notif.title || "").toLowerCase();
    const notifContent = (notif.content || notif.message || "").toLowerCase();

    // A. Thông báo từ chối gửi cho người xin quyền ("Yêu cầu quyền truy cập bị từ chối")
    const isRejectionNotice =
      notifTitle.includes("từ chối") ||
      notifContent.includes("đã từ chối") ||
      notifContent.includes("bị từ chối");

    // B. Yêu cầu cấp quyền gửi cho CHỦ SỞ HỮU (Chỉ khi là yêu cầu đến chủ sở hữu để duyệt)
    const isOwnerAccessRequest =
      !isRejectionNotice &&
      (notifTitle === "yêu cầu quyền truy cập" ||
        notifTitle.startsWith("yêu cầu quyền truy cập")) &&
      (notifContent.includes("yêu cầu quyền") ||
        notifContent.includes("xin quyền"));

    // C. Thông báo chấp thuận / chia sẻ gửi cho người nhận
    const isSharedOrApproved =
      notifTitle.includes("chia sẻ") ||
      notifTitle.includes("chấp thuận") ||
      notifContent.includes("đã chia sẻ") ||
      notifContent.includes("đã chấp thuận");

    // 2. Hiển thị nhãn trạng thái trực quan trên dropdown
    const notifContentEl = itemNode.querySelector(".notif-content");
    if (isRejectionNotice) {
      itemNode.style.cursor = "default";
    } else if (
      notifContentEl &&
      !notifContentEl.querySelector(".notif-status-badge") &&
      isOwnerAccessRequest
    ) {
      let reqSender = notif.senderEmail;
      const rawMsg = notif.content || notif.message || "";
      if (!reqSender) {
        const m = rawMsg.match(
          /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/,
        );
        reqSender = m ? m[1] : "";
      }
      const qm = rawMsg.match(/['"‘“]([^'"’“”]+)['"’”]/);
      const reqTarget = qm ? qm[1].trim() : "";

      let dec = null;
      if (notif.id) {
        try {
          dec = JSON.parse(
            localStorage.getItem("notif_decision_" + notif.id) || "null",
          );
        } catch (_) {}
      }
      if (!dec && reqSender && reqTarget) {
        try {
          dec = JSON.parse(
            localStorage.getItem(
              "notif_decision_" + reqSender + "_" + reqTarget,
            ) || "null",
          );
        } catch (_) {}
      }

      if (dec && dec.status === "APPROVED") {
        const badgeSpan = document.createElement("div");
        badgeSpan.className = "notif-status-badge badge-approved";
        badgeSpan.innerHTML =
          '<i class="ph-bold ph-check-circle" style="color:#16a34a; font-size:13px;"></i> <span style="color:#15803d; font-weight:600; font-size:11.5px;">Đã chấp thuận</span>';
        badgeSpan.style.cssText =
          "display:inline-flex; align-items:center; gap:4px; margin-top:5px; padding:2px 8px; border-radius:12px; background:#f0fdf4; border:1px solid #bbf7d0; width:fit-content;";
        notifContentEl.appendChild(badgeSpan);
      } else if (dec && dec.status === "REJECTED") {
        const badgeSpan = document.createElement("div");
        badgeSpan.className = "notif-status-badge badge-rejected";
        badgeSpan.innerHTML =
          '<i class="ph-bold ph-x-circle" style="color:#dc2626; font-size:13px;"></i> <span style="color:#b91c1c; font-weight:600; font-size:11.5px;">Đã từ chối</span>';
        badgeSpan.style.cssText =
          "display:inline-flex; align-items:center; gap:4px; margin-top:5px; padding:2px 8px; border-radius:12px; background:#fef2f2; border:1px solid #fecaca; width:fit-content;";
        notifContentEl.appendChild(badgeSpan);
      }
    }

    // Xử lý sự kiện click từng thông báo để đánh dấu đã đọc và chuyển đến xem tệp
    itemNode.addEventListener("click", async (e) => {
      // 1. Đánh dấu đã đọc nếu là thông báo chưa đọc
      if (itemNode.classList.contains("unread")) {
        try {
          fetchWithAuth(`/notifications/${notif.id}/read`, { method: "PATCH" });
          itemNode.classList.remove("unread");
          const dot = itemNode.querySelector(".unread-dot");
          if (dot) dot.remove();

          // Cập nhật số lượng trên chuông
          const indicatorEl = document.querySelector(
            "#notificationBtn .indicator",
          );
          const badgeEl = document.querySelector(".notif-badge");

          let currentCount = parseInt(indicatorEl?.textContent || "0", 10);
          if (currentCount > 0) {
            currentCount--;
            if (currentCount === 0) {
              if (indicatorEl) indicatorEl.style.display = "none";
              if (badgeEl) badgeEl.style.display = "none";
            } else {
              if (indicatorEl) indicatorEl.textContent = currentCount;
              if (badgeEl) badgeEl.textContent = currentCount;
            }
          }
        } catch (err) {
          console.error("Lỗi khi đánh dấu đã đọc 1 thông báo:", err);
        }
      }

      // 2. Nếu là thông báo bị từ chối gửi cho bên người đi xin quyền:
      // "kích vô ko có out khỏi màn hình thông báo vậy kiểu kích vô mà ko có động tỉnh gì á cho link bị từ chối"
      // -> Giữ nguyên dropdown, không out màn hình thông báo, không có động tĩnh gì
      if (isRejectionNotice) {
        return;
      }

      // 3. Tự động đóng dropdown thông báo khi click các thông báo có chuyển hướng / mở xem
      const notifDropdown = document.getElementById("notificationDropdown");
      if (notifDropdown) notifDropdown.classList.remove("show");

      // 4. Nếu là yêu cầu quyền gửi đến CHỦ SỞ HỮU -> mở cửa sổ pop-up Đồng ý / Từ chối
      if (isOwnerAccessRequest) {
        openAccessRequestDecisionModal(notif);
        return;
      }

      // 5. Nếu là thông báo được chấp thuận hoặc chia sẻ tệp mới -> Mở xem tệp trực tiếp trên Dashboard
      // "còn bên chủ link chấp nhận thì bên người yêu cầu kích vô xem được link đó mà hiện luôn file đó lên màn hình dashboard á ở mục tệp của tôi á"
      await openNotificationTarget(notif);
    });

    // Ẩn các thông báo từ vị trí thứ 6 trở đi
    if (index >= 5) {
      itemNode.style.display = "none";
      itemNode.classList.add("extra-notif");
    }

    // Nhét phần tử vừa tạo vào danh sách (phải chèn TRƯỚC footer)
    const footer = notifList.querySelector(".notif-footer");
    if (footer) {
      notifList.insertBefore(clone, footer);
    } else {
      notifList.appendChild(clone);
    }
  });

  // Xử lý nút Xem tất cả
  const viewAllBtn = document.getElementById("viewAllNotifBtn");
  if (viewAllBtn) {
    if (notifications.length > 5) {
      viewAllBtn.parentElement.style.display = "block";
      viewAllBtn.onclick = async (e) => {
        e.preventDefault();
        // Hiện tất cả các thông báo bị ẩn
        notifList
          .querySelectorAll(".extra-notif")
          .forEach((el) => (el.style.display = "flex"));
        // Ẩn nút xem tất cả sau khi đã mở rộng
        viewAllBtn.parentElement.style.display = "none";

        // Tự động đánh dấu đã đọc và gọi API cho các mục chưa đọc
        const unreadItems = notifList.querySelectorAll(".notif-item.unread");
        if (unreadItems.length > 0) {
          try {
            const promises = Array.from(unreadItems).map((item) => {
              const id = item.dataset.id;
              if (id)
                return fetchWithAuth(`/notifications/${id}/read`, {
                  method: "PATCH",
                });
            });
            await Promise.all(promises);

            unreadItems.forEach((item) => {
              item.classList.remove("unread");
              const dot = item.querySelector(".unread-dot");
              if (dot) dot.remove();
            });

            if (indicator) indicator.style.display = "none";
            if (badge) badge.style.display = "none";
          } catch (err) {
            console.error("Lỗi khi đánh dấu đã đọc:", err);
          }
        }
      };
    } else {
      // Nếu ít hơn hoặc bằng 5 thông báo thì ẩn luôn nút Xem tất cả
      viewAllBtn.parentElement.style.display = "none";
    }
  }

  // Cập nhật badge số lượng chưa đọc
  if (unreadCount > 0) {
    if (indicator) {
      indicator.textContent = unreadCount; // Gán số vào badge chuông
      indicator.style.display = "flex";
    }
    if (badge) {
      badge.textContent = unreadCount; // Gán số vào badge header
      badge.style.display = "inline-block";
    }
  } else {
    // Không có thông báo chưa đọc → ẩn cả 2 badge
    if (indicator) indicator.style.display = "none";
    if (badge) badge.style.display = "none";
  }
};

// ================================================================
// BADGE SỐ LƯỢNG FILE ĐƯỢC CHIA SẺ
// ================================================================

/**
 * Lấy số lượng file/folder người khác chia sẻ cho mình
 * và hiển thị lên badge của tab "Được chia sẻ" trong Sidebar
 */
window.fetchSharedCountBadge = async function () {
  try {
    const response = await fetchWithAuth("/shares/shared-with-me");
    if (response && response.ok) {
      const sharedList = await response.json();

      let items = [];
      if (Array.isArray(sharedList)) {
        items = sharedList;
      } else if (sharedList && typeof sharedList === "object") {
        const f1 = sharedList.folders || sharedList.subfolders || [];
        const f2 = sharedList.files || [];
        items = [...f1, ...f2];
      }

      const totalItems = items.length;

      // Tìm badge trong Sidebar
      const sidebarBadge = document.querySelector(
        '.nav-item[data-view="shared"] .badge',
      );
      if (sidebarBadge) {
        // Luôn hiển thị số
        sidebarBadge.textContent = totalItems;
      }
    }
  } catch (error) {
    console.warn("Không thể lấy số lượng tệp chia sẻ", error);
  }
};

// ================================================================
// TỰ ĐỘNG THĂM DÒ THÔNG BÁO THỜI GIAN THỰC (REAL-TIME NOTIFICATION POLLING)
// ================================================================
(function initRealtimeNotificationPolling() {
  if (window.__realtimeNotifPollingStarted) return;
  window.__realtimeNotifPollingStarted = true;

  // Thêm CSS animation rung chuông vào document
  if (!document.getElementById("notif-wiggle-keyframes")) {
    const style = document.createElement("style");
    style.id = "notif-wiggle-keyframes";
    style.textContent = `
      @keyframes notifBellWiggle {
        0%, 100% { transform: rotate(0deg); }
        20% { transform: rotate(15deg); }
        40% { transform: rotate(-15deg); }
        60% { transform: rotate(10deg); }
        80% { transform: rotate(-10deg); }
      }
      .bell-wiggle {
        animation: notifBellWiggle 0.6s ease-in-out;
      }
    `;
    document.head.appendChild(style);
  }

  // Chu kỳ thăm dò 3.5 giây / lần
  setInterval(() => {
    // Chỉ thăm dò khi người dùng đã đăng nhập và tab không bị ẩn hoàn toàn
    if (
      document.visibilityState !== "hidden" &&
      localStorage.getItem("jwt_token")
    ) {
      if (typeof window.fetchNotifications === "function") {
        window.fetchNotifications(true);
      }
      if (typeof window.fetchSharedCountBadge === "function") {
        window.fetchSharedCountBadge();
      }
    }
  }, 3500);

  // Khi người dùng chuyển lại tab này, kiểm tra ngay lập tức
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && localStorage.getItem("jwt_token")) {
      if (typeof window.fetchNotifications === "function") {
        window.fetchNotifications(true);
      }
      if (typeof window.fetchSharedCountBadge === "function") {
        window.fetchSharedCountBadge();
      }
    }
  });
})();
