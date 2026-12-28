/**
 * 7A Intelligence (7AI) - Sevnix UNIX Shell Simulation Engine
 * Copyright (c) 2026 Ahmad Ilham Kurniawan, KaProject Labs, Mugaru.DEV-404-NEW
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 */

class SevnixShell {
  hostname: string;
  kernel: string;
  version: string;
  uptimeStart: number;
  sessions: Map<string, any>;
  fs: Record<string, any>;

  constructor() {
    this.hostname = "sevnix-7ai";
    this.kernel = "Linux sevnix 6.1.0-7ai-generic #1 SMP PREEMPT_DYNAMIC 2026 x86_64 GNU/Linux";
    this.version = "Sevnix OS 2026.1 LTS (7A Intelligence)";
    this.uptimeStart = Date.now();
    this.sessions = new Map(); // chatId -> { cwd, user, history }

    // Virtual In-Memory File System
    this.fs = {
      "/": {
        type: "dir",
        content: ["bin", "etc", "home", "var", "tmp", "proc"]
      },
      "/bin": {
        type: "dir",
        content: ["ls", "cat", "echo", "pwd", "cd", "mkdir", "touch", "rm", "uname", "whoami", "date", "uptime", "neofetch", "help", "ps", "clear", "history", "sevnix"]
      },
      "/etc": {
        type: "dir",
        content: ["hostname", "os-release", "motd", "issue"]
      },
      "/etc/hostname": {
        type: "file",
        content: "sevnix-7ai\n"
      },
      "/etc/os-release": {
        type: "file",
        content: `NAME="Sevnix OS"\nVERSION="2026.1 LTS (7A Edition)"\nID=sevnix\nPRETTY_NAME="Sevnix Linux 7AI (2026)"\nHOME_URL="https://github.com/KaProject-Labs"\nSUPPORT_URL="https://github.com/KaProject-Labs/7ai"\n`
      },
      "/etc/motd": {
        type: "file",
        content: `=======================================================\n  SEVNIX UNIX SHELL SIMULATOR - 7A INTELLIGENCE (7AI)\n  (c) 2026 Ahmad Ilham Kurniawan, KaProject Labs\n  Released under the GNU General Public License v3.0\n=======================================================\nKetik 'help' untuk daftar perintah Linux yang didukung.\n`
      },
      "/etc/issue": {
        type: "file",
        content: "Sevnix OS 2026.1 LTS \\n \\l\n\n"
      },
      "/home": {
        type: "dir",
        content: ["student"]
      },
      "/home/student": {
        type: "dir",
        content: ["catatan.txt", "pr_sekolah.txt", "readme.txt"]
      },
      "/home/student/readme.txt": {
        type: "file",
        content: "Selamat datang di simulasi UNIX Shell Sevnix! Lingkungan ini dibuat untuk siswa-siswi kelas 7A belajar perintah dasar Linux & sistem operasi open-source.\n"
      },
      "/home/student/catatan.txt": {
        type: "file",
        content: "Jadwal Belajar Bersama:\n- Diskusi materi informatika & aljabar setiap sore di grup 7A.\n- Praktik simulasi Sevnix shell: ls, cd, cat, neofetch!\n"
      },
      "/home/student/pr_sekolah.txt": {
        type: "file",
        content: "PR Terjadwal:\n1. Matematika: Latihan Operasi Hitung Aljabar\n2. IPA: Klasifikasi Makhluk Hidup & Organel Sel\n3. Informatika: Simulasi Perintah Dasar Linux di 7AI Sevnix\n"
      },
      "/var": {
        type: "dir",
        content: ["log"]
      },
      "/var/log": {
        type: "dir",
        content: ["syslog", "auth.log"]
      },
      "/var/log/syslog": {
        type: "file",
        content: "[SYSTEM] Sevnix kernel initialized successfully.\n[SYSTEM] 7AI daemon service started on PID 777.\n[NETWORK] Multi-group sockets active and listening.\n"
      },
      "/var/log/auth.log": {
        type: "file",
        content: "[AUTH] Root Admin authenticated via terminal token.\n[AUTH] Student session established.\n"
      },
      "/tmp": {
        type: "dir",
        content: []
      },
      "/proc": {
        type: "dir",
        content: ["version", "uptime", "cpuinfo", "meminfo"]
      },
      "/proc/version": {
        type: "file",
        content: "Linux version 6.1.0-7ai-generic (build@sevnix) (gcc version 12.2.0) 2026\n"
      },
      "/proc/cpuinfo": {
        type: "file",
        content: "model name : 7AI Neural Cognitive CPU @ 3.80GHz\ncores : 8\ncache size : 32768 KB\n"
      },
      "/proc/meminfo": {
        type: "file",
        content: "MemTotal:       16384256 kB\nMemFree:        12450128 kB\nMemAvailable:   14102940 kB\n"
      }
    };
  }

  getSession(chatId, userName = "student") {
    if (!this.sessions.has(chatId)) {
      this.sessions.set(chatId, {
        cwd: "/home/student",
        user: userName.toLowerCase().replace(/[^a-z0-9]/g, "_") || "student",
        history: []
      });
    }
    return this.sessions.get(chatId);
  }

  resolvePath(cwd, targetPath) {
    if (!targetPath) return cwd;
    if (targetPath.startsWith("/")) {
      return pathNormalize(targetPath);
    }
    return pathNormalize(`${cwd}/${targetPath}`);
  }

  execute(chatId, commandString, userName = "student") {
    const session = this.getSession(chatId, userName);
    const trimmed = (commandString || "").trim();
    if (!trimmed) {
      return this.renderBanner(session);
    }

    session.history.push(trimmed);
    if (session.history.length > 50) session.history.shift();

    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const args = parts.slice(1);

    switch (cmd) {
      case "help": {
        return (
`🐧 *DAFTAR PERINTAH SEVNIX UNIX SHELL*
─────────────────────────────────────
• \`ls [-la] [path]\` : Melihat isi direktori berkas
• \`cd <path>\` : Berpindah direktori aktif
• \`pwd\` : Menampilkan direktori saat ini
• \`cat <file>\` : Membaca isi berkas teks
• \`echo <teks>\` : Menampilkan teks ke terminal
• \`touch <file>\` : Membuat berkas baru kosong
• \`mkdir <dir>\` : Membuat direktori/folder baru
• \`rm <file>\` : Menghapus berkas
• \`neofetch\` : Informasi grafis sistem Sevnix
• \`uname -a\` : Informasi kernel & arsitektur sistem
• \`whoami\` : Menampilkan nama user aktif
• \`date\` : Menampilkan tanggal dan waktu sistem
• \`uptime\` : Waktu aktif server Sevnix
• \`ps\` : Menampilkan tabel proses berjalan
• \`clear\` : Mereset sesi terminal Sevnix
• \`history\` : Riwayat perintah yang telah diketik
─────────────────────────────────────
💡 *Tips:* Ketik \`!sevnix <perintah>\` atau \`!sh <perintah>\`!`);
      }

      case "neofetch": {
        const uptimeMin = Math.floor((Date.now() - this.uptimeStart) / 60000);
        return (
`\`\`\`
   /\\_/\\     student@sevnix-7ai
  ( o.o )    ------------------
   > ^ <     OS: Sevnix OS 2026.1 LTS x86_64
  /     \\    Host: 7A Intelligence Classroom
 / |   | \\   Kernel: 6.1.0-7ai-generic
(__|___|__)  Uptime: ${uptimeMin} mins
             Shell: sevnix-sh v1.4
             CPU: 7AI Neural Engine (8) @ 3.8GHz
             Memory: 3934MiB / 16384MiB
             License: GNU GPL-3.0
\`\`\``);
      }

      case "uname": {
        if (args.includes("-a") || args.length === 0) {
          return this.kernel;
        }
        if (args.includes("-r")) return "6.1.0-7ai-generic";
        if (args.includes("-s")) return "Linux";
        if (args.includes("-m")) return "x86_64";
        return "Sevnix";
      }

      case "whoami": {
        return session.user;
      }

      case "pwd": {
        return session.cwd;
      }

      case "date": {
        return new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) + " WIB";
      }

      case "uptime": {
        const diffMs = Date.now() - this.uptimeStart;
        const mins = Math.floor(diffMs / 60000);
        const hours = Math.floor(mins / 60);
        return `up ${hours} hours, ${mins % 60} minutes, 1 user, load average: 0.12, 0.08, 0.05`;
      }

      case "clear": {
        session.cwd = "/home/student";
        return "🧹 Layar Sevnix telah dibersihkan. Direktori aktif kembali ke /home/student.";
      }

      case "cd": {
        const target = args[0] || "/home/student";
        if (target === "~") {
          session.cwd = "/home/student";
          return `Direktori diubah ke: ${session.cwd}`;
        }
        const resolved = this.resolvePath(session.cwd, target);
        if (this.fs[resolved] && this.fs[resolved].type === "dir") {
          session.cwd = resolved;
          return `Direktori diubah ke: ${session.cwd}`;
        }
        return `sevnix: cd: ${target}: No such file or directory`;
      }

      case "ls": {
        let showDetails = false;
        let targetPath = session.cwd;

        for (const arg of args) {
          if (arg.startsWith("-")) {
            if (arg.includes("l") || arg.includes("a")) showDetails = true;
          } else {
            targetPath = this.resolvePath(session.cwd, arg);
          }
        }

        const dirObj = this.fs[targetPath];
        if (!dirObj) {
          return `sevnix: ls: cannot access '${targetPath}': No such file or directory`;
        }
        if (dirObj.type === "file") {
          return targetPath.split("/").pop();
        }

        const items = dirObj.content || [];
        if (!showDetails) {
          return items.length > 0 ? items.join("   ") : "(direktori kosong)";
        }

        let output = `total ${items.length * 4}\n`;
        output += `drwxr-xr-x 2 ${session.user} ${session.user} 4096 Nov 25 . \n`;
        output += `drwxr-xr-x 4 root    root    4096 Nov 25 ..\n`;
        for (const item of items) {
          const itemPath = targetPath === "/" ? `/${item}` : `${targetPath}/${item}`;
          const isDir = this.fs[itemPath]?.type === "dir";
          const perm = isDir ? "drwxr-xr-x" : "-rw-r--r--";
          const size = isDir ? 4096 : (this.fs[itemPath]?.content?.length || 0);
          output += `${perm} 1 ${session.user} ${session.user} ${String(size).padStart(5, " ")} Nov 25 ${item}\n`;
        }
        return `\`\`\`\n${output}\`\`\``;
      }

      case "cat": {
        if (args.length === 0) {
          return "sevnix: cat: missing operand";
        }
        const targetPath = this.resolvePath(session.cwd, args[0]);
        const fileObj = this.fs[targetPath];
        if (!fileObj) {
          return `sevnix: cat: ${args[0]}: No such file or directory`;
        }
        if (fileObj.type === "dir") {
          return `sevnix: cat: ${args[0]}: Is a directory`;
        }
        return fileObj.content || "";
      }

      case "echo": {
        const fullArg = args.join(" ");
        if (fullArg.includes(">")) {
          const [text, filename] = fullArg.split(">").map(s => s.trim());
          if (!filename) return "sevnix: syntax error near unexpected token 'newline'";
          const targetPath = this.resolvePath(session.cwd, filename);
          const parentDir = targetPath.substring(0, targetPath.lastIndexOf("/")) || "/";

          if (!this.fs[parentDir] || this.fs[parentDir].type !== "dir") {
            return `sevnix: ${filename}: No such file or directory`;
          }

          this.fs[targetPath] = { type: "file", content: text.replace(/^["']|["']$/g, "") + "\n" };
          const baseName = targetPath.split("/").pop();
          if (!this.fs[parentDir].content.includes(baseName)) {
            this.fs[parentDir].content.push(baseName);
          }
          return `[sevnix] Berhasil menulis ke berkas ${filename}`;
        }
        return fullArg.replace(/^["']|["']$/g, "");
      }

      case "touch": {
        if (!args[0]) return "sevnix: touch: missing file operand";
        const targetPath = this.resolvePath(session.cwd, args[0]);
        const parentDir = targetPath.substring(0, targetPath.lastIndexOf("/")) || "/";

        if (!this.fs[parentDir] || this.fs[parentDir].type !== "dir") {
          return `sevnix: cannot touch '${args[0]}': No such file or directory`;
        }

        if (!this.fs[targetPath]) {
          this.fs[targetPath] = { type: "file", content: "" };
          const baseName = targetPath.split("/").pop();
          this.fs[parentDir].content.push(baseName);
        }
        return `[sevnix] Berkas '${args[0]}' siap.`;
      }

      case "mkdir": {
        if (!args[0]) return "sevnix: mkdir: missing operand";
        const targetPath = this.resolvePath(session.cwd, args[0]);
        const parentDir = targetPath.substring(0, targetPath.lastIndexOf("/")) || "/";

        if (!this.fs[parentDir] || this.fs[parentDir].type !== "dir") {
          return `sevnix: cannot create directory '${args[0]}': No such file or directory`;
        }
        if (this.fs[targetPath]) {
          return `sevnix: cannot create directory '${args[0]}': File exists`;
        }

        this.fs[targetPath] = { type: "dir", content: [] };
        const baseName = targetPath.split("/").pop();
        this.fs[parentDir].content.push(baseName);
        return `[sevnix] Direktori '${args[0]}' berhasil dibuat.`;
      }

      case "rm": {
        if (!args[0]) return "sevnix: rm: missing operand";
        const targetName = args.filter(a => !a.startsWith("-"))[0];
        if (!targetName) return "sevnix: rm: missing operand";

        const targetPath = this.resolvePath(session.cwd, targetName);
        if (!this.fs[targetPath]) {
          return `sevnix: cannot remove '${targetName}': No such file or directory`;
        }
        if (targetPath === "/" || targetPath === "/bin" || targetPath === "/etc") {
          return `sevnix: cannot remove '${targetName}': Permission denied (System Protected)`;
        }

        const parentDir = targetPath.substring(0, targetPath.lastIndexOf("/")) || "/";
        const baseName = targetPath.split("/").pop();
        delete this.fs[targetPath];
        if (this.fs[parentDir]) {
          this.fs[parentDir].content = this.fs[parentDir].content.filter(i => i !== baseName);
        }
        return `[sevnix] Berhasil menghapus '${targetName}'.`;
      }

      case "ps": {
        return (
`\`\`\`
  PID TTY          TIME CMD
    1 ?        00:00:02 init [systemd]
    2 ?        00:00:00 kthreadd
  104 ?        00:00:01 sevnix-daemon
  777 pts/0    00:00:15 7ai-bot.js
 1024 pts/1    00:00:00 sevnix-sh
\`\`\``);
      }

      case "history": {
        if (session.history.length === 0) return "Belum ada riwayat perintah.";
        return session.history.map((h, i) => ` ${i + 1}  ${h}`).join("\n");
      }

      default:
        return `sevnix: ${cmd}: command not found. Ketik 'help' untuk daftar perintah yang tersedia.`;
    }
  }

  renderBanner(session) {
    return (
`🖥️ *SEVNIX UNIX SHELL SIMULATOR (7AI)* 🐧
──────────────────────────────────────
Versi: *${this.version}*
Prompt: \`${session.user}@${this.hostname}:${session.cwd}$ \`

Ketik \`!sevnix <perintah>\` atau \`!sh <perintah>\` untuk menjalankan perintah Linux virtual!

*Perintah Populer:*
• \`!sh neofetch\` : Info sistem grafis
• \`!sh ls -la\` : Daftar berkas detail
• \`!sh cat readme.txt\` : Membaca berkas
• \`!sh pwd\` / \`!sh cd ..\` : Navigasi folder
• \`!sh help\` : Daftar seluruh perintah
──────────────────────────────────────
_Dibuat untuk edukasi sistem operasi open-source kelas 7A._`);
  }
}

function pathNormalize(p) {
  const parts = p.split("/").filter(Boolean);
  const resolved = [];
  for (const part of parts) {
    if (part === ".") continue;
    if (part === "..") {
      resolved.pop();
    } else {
      resolved.push(part);
    }
  }
  return "/" + resolved.join("/");
}

export const sevnix = new SevnixShell();
export default sevnix;
