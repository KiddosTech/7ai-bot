/**
 * 7A Intelligence (7AI) - Multiplayer UNO Card Game Engine
 * Copyright (c) 2026 Ahmad Ilham Kurniawan, KaProject Labs, Mugaru.DEV-404-NEW
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 */

const COLORS = ["red", "blue", "green", "yellow"];
const COLOR_EMOJIS = {
  red: "🔴 Merah",
  blue: "🔵 Biru",
  green: "🟢 Hijau",
  yellow: "🟡 Kuning",
  wild: "🌈 Wild"
};

const COLOR_CODES = {
  r: "red",
  b: "blue",
  g: "green",
  y: "yellow",
  red: "red",
  blue: "blue",
  green: "green",
  yellow: "yellow",
  merah: "red",
  biru: "blue",
  hijau: "green",
  kuning: "yellow"
};

class UnoEngine {
  games: Map<string, any>;

  constructor() {
    this.games = new Map(); // chatId -> UnoGame
  }

  createDeck() {
    const deck = [];
    for (const color of COLORS) {
      deck.push({ color, value: "0" });
      for (let i = 1; i <= 9; i++) {
        deck.push({ color, value: String(i) });
        deck.push({ color, value: String(i) });
      }
      for (const action of ["skip", "reverse", "draw2"]) {
        deck.push({ color, value: action });
        deck.push({ color, value: action });
      }
    }
    for (let i = 0; i < 4; i++) {
      deck.push({ color: "wild", value: "wild" });
      deck.push({ color: "wild", value: "wild_draw4" });
    }
    return this.shuffle(deck);
  }

  shuffle(deck) {
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  formatCard(card) {
    const colorLabel = COLOR_EMOJIS[card.color] || card.color;
    let valLabel = card.value;
    if (card.value === "skip") valLabel = "⛔ Skip";
    else if (card.value === "reverse") valLabel = "🔄 Reverse";
    else if (card.value === "draw2") valLabel = "➕2 (Draw 2)";
    else if (card.value === "wild") valLabel = "🌈 Wild";
    else if (card.value === "wild_draw4") valLabel = "🌈➕4 (Wild Draw 4)";

    return `[${colorLabel} ${valLabel}]`;
  }

  startLobby(chatId, hostJid, hostName) {
    if (this.games.has(chatId)) {
      return { error: "Sudah ada sesi permainan UNO di chat ini! Ketik !uno status atau !uno reset." };
    }

    const game = {
      chatId,
      state: "lobby",
      host: { jid: hostJid, name: hostName },
      players: [{ jid: hostJid, name: hostName, hand: [], calledUno: false }],
      deck: [],
      discardPile: [],
      currentTurnIndex: 0,
      direction: 1, // 1 = clockwise, -1 = counter-clockwise
      activeColor: null,
      topCard: null,
      createdAt: Date.now()
    };

    this.games.set(chatId, game);
    return {
      success: true,
      message: `🎴 *LOBBY UNO BERHASIL DIBUAT!*\n\n` +
        `👑 *Host:* ${hostName}\n` +
        `👥 *Pemain Terdaftar (1/6):*\n1. ${hostName}\n\n` +
        `Pemain lain dapat bergabung dengan mengetik: \`!uno join\`\n` +
        `Host dapat memulai permainan jika minimal 2 orang telah bergabung dengan mengetik: \`!uno deal\``
    };
  }

  joinLobby(chatId, playerJid, playerName) {
    const game = this.games.get(chatId);
    if (!game) return { error: "Belum ada lobby UNO di chat ini. Ketik `!uno mulai` untuk membuat lobby baru!" };
    if (game.state !== "lobby") return { error: "Permainan UNO sudah berlangsung!" };
    if (game.players.some(p => p.jid === playerJid)) return { error: "Kamu sudah terdaftar di dalam permainan ini!" };
    if (game.players.length >= 6) return { error: "Lobby UNO sudah penuh (Maksimal 6 pemain)!" };

    game.players.push({ jid: playerJid, name: playerName, hand: [], calledUno: false });

    return {
      success: true,
      message: `🎉 *${playerName}* bergabung ke permainan UNO! (Total: ${game.players.length}/6 Pemain)\n` +
        `Host (${game.host.name}) dapat mengetik \`!uno deal\` untuk membagikan kartu.`
    };
  }

  dealCards(chatId, requestingJid) {
    const game = this.games.get(chatId);
    if (!game) return { error: "Belum ada lobby UNO di chat ini." };
    if (game.state !== "lobby") return { error: "Permainan sudah dimulai!" };
    if (game.players.length < 2) return { error: "Minimal 2 pemain diperlukan untuk memulai UNO! Ajak teman dengan `!uno join`." };

    game.deck = this.createDeck();
    game.discardPile = [];

    // Deal 7 cards to each player
    for (const p of game.players) {
      p.hand = game.deck.splice(0, 7);
      p.calledUno = false;
    }

    // Flip first card (must not be wild_draw4)
    let firstCard = game.deck.pop();
    while (firstCard.value === "wild_draw4") {
      game.deck.unshift(firstCard);
      firstCard = game.deck.pop();
    }

    game.discardPile.push(firstCard);
    game.topCard = firstCard;
    game.activeColor = firstCard.color === "wild" ? "red" : firstCard.color;
    game.state = "playing";
    game.currentTurnIndex = 0;

    const currentPlayer = game.players[game.currentTurnIndex];

    return {
      success: true,
      game,
      message: `🃏 *PERMAINAN UNO RESMI DIMULAI!* 🃏\n\n` +
        `🎴 *Kartu Pertama:* ${this.formatCard(game.topCard)}\n` +
        `🎨 *Warna Aktif:* ${COLOR_EMOJIS[game.activeColor]}\n\n` +
        `👉 *Giliran Pertama:* @${currentPlayer.jid.split("@")[0]} (${currentPlayer.name})\n\n` +
        `_Ketik \`!uno cards\` untuk melihat kartumu atau \`!uno play <warna> <nilai>\` untuk mengeluarkan kartu!_`
    };
  }

  getPlayerHand(chatId, playerJid) {
    const game = this.games.get(chatId);
    if (!game || game.state !== "playing") return null;
    const player = game.players.find(p => p.jid === playerJid);
    if (!player) return null;

    let text = `🎴 *KARTU UNO MILIKMU (${player.name})* 🎴\n────────────────────────────\n`;
    player.hand.forEach((c, idx) => {
      text += `${idx + 1}. ${this.formatCard(c)}\n`;
    });
    text += `────────────────────────────\n` +
      `Kartu Teratas Meja: ${this.formatCard(game.topCard)} (${COLOR_EMOJIS[game.activeColor]})\n` +
      `*Cara Main:* \`!uno play <nomor_kartu>\` atau \`!uno play <warna> <nilai>\`\n` +
      `_Contoh: \`!uno play 1\` atau \`!uno play red 5\` atau \`!uno play wild biru\`_`;

    return text;
  }

  parseCardInput(player, inputStr, chosenColorArg) {
    const hand = player.hand;
    const clean = inputStr.trim().toLowerCase();

    // Check if index number 1..hand.length
    const numIdx = parseInt(clean, 10);
    if (!isNaN(numIdx) && numIdx >= 1 && numIdx <= hand.length) {
      return { card: hand[numIdx - 1], index: numIdx - 1, chosenColor: chosenColorArg };
    }

    // Try color + value parsing (e.g. "red 5", "r5", "blue skip", "wild")
    for (let i = 0; i < hand.length; i++) {
      const c = hand[i];
      if (c.color === "wild") {
        if (clean.includes("wild") || clean === "w") {
          return { card: c, index: i, chosenColor: chosenColorArg || "red" };
        }
      } else {
        const fullSpec = `${c.color} ${c.value}`.toLowerCase();
        const shortSpec = `${c.color[0]}${c.value}`.toLowerCase();
        if (clean === fullSpec || clean === shortSpec || clean === c.value.toLowerCase()) {
          return { card: c, index: i, chosenColor: null };
        }
      }
    }

    return null;
  }

  playCard(chatId, playerJid, cardInput, chosenColorArg) {
    const game = this.games.get(chatId);
    if (!game || game.state !== "playing") return { error: "Tidak ada permainan UNO yang aktif." };

    const currentPlayer = game.players[game.currentTurnIndex];
    if (currentPlayer.jid !== playerJid) {
      return { error: `Bukan giliranmu! Sekarang giliran @${currentPlayer.jid.split("@")[0]} (${currentPlayer.name}).` };
    }

    const parsed = this.parseCardInput(currentPlayer, cardInput, chosenColorArg);
    if (!parsed) {
      return { error: `Kartu *"${cardInput}"* tidak ditemukan di tanganmu. Ketik \`!uno cards\` untuk melihat nomor kartu yang kamu miliki.` };
    }

    const { card, index, chosenColor } = parsed;

    // Check legality: matching color, matching value, or wild
    const isColorMatch = card.color === game.activeColor;
    const isValueMatch = card.value === game.topCard.value;
    const isWild = card.color === "wild";

    if (!isColorMatch && !isValueMatch && !isWild) {
      return {
        error: `Kartu ${this.formatCard(card)} tidak cocok dengan kartu meja ${this.formatCard(game.topCard)} (${COLOR_EMOJIS[game.activeColor]})! Gunakan kartu sewarna, bernilai sama, atau Wild.`
      };
    }

    // Remove from player's hand
    currentPlayer.hand.splice(index, 1);
    game.discardPile.push(card);
    game.topCard = card;

    let extraEffectText = "";
    let nextStep = 1;

    // Handle Wild Card Color Choice
    if (isWild) {
      const validColor = COLOR_CODES[chosenColor?.toLowerCase()] || "red";
      game.activeColor = validColor;
      extraEffectText = `\n🌈 Warna diubah menjadi: *${COLOR_EMOJIS[validColor]}*!`;
    } else {
      game.activeColor = card.color;
    }

    // Check Win Condition
    if (currentPlayer.hand.length === 0) {
      this.games.delete(chatId);
      return {
        isGameOver: true,
        winner: currentPlayer,
        message: `🏆 *SELAMAT! @${currentPlayer.jid.split("@")[0]} (${currentPlayer.name}) MEMENANGKAN PERMAINAN UNO!* 🎉\n\n` +
          `🎁 Hadiah: *+50 Poin!*\n` +
          `Semua kartu telah habis dimainkan dengan gemilang! Ketik \`!uno mulai\` untuk ronde berikutnya!`
      };
    }

    // UNO Call notification
    if (currentPlayer.hand.length === 1) {
      extraEffectText += `\n⚠️ *UNO!* @${currentPlayer.jid.split("@")[0]} hanya memiliki *1 KARTU TERSISA!*`;
    }

    // Card Special Actions
    if (card.value === "skip") {
      nextStep = 2;
      extraEffectText += `\n⛔ Pemain selanjutnya dilewati (SKIP)!`;
    } else if (card.value === "reverse") {
      if (game.players.length === 2) {
        nextStep = 2; // In 2 players, reverse acts like a skip
      } else {
        game.direction *= -1;
      }
      extraEffectText += `\n🔄 Arah giliran dibalik!`;
    } else if (card.value === "draw2") {
      const targetIndex = this.getNextPlayerIndex(game, 1);
      const targetPlayer = game.players[targetIndex];
      const drawn = this.drawFromDeck(game, 2);
      targetPlayer.hand.push(...drawn);
      nextStep = 2;
      extraEffectText += `\n➕2 @${targetPlayer.jid.split("@")[0]} mengambil 2 kartu dan giliran dilewati!`;
    } else if (card.value === "wild_draw4") {
      const targetIndex = this.getNextPlayerIndex(game, 1);
      const targetPlayer = game.players[targetIndex];
      const drawn = this.drawFromDeck(game, 4);
      targetPlayer.hand.push(...drawn);
      nextStep = 2;
      extraEffectText += `\n🌈➕4 @${targetPlayer.jid.split("@")[0]} mengambil 4 kartu dan giliran dilewati!`;
    }

    // Advance Turn
    game.currentTurnIndex = this.getNextPlayerIndex(game, nextStep);
    const nextPlayer = game.players[game.currentTurnIndex];

    return {
      success: true,
      message: `🎴 @${currentPlayer.jid.split("@")[0]} memainkan ${this.formatCard(card)}!${extraEffectText}\n\n` +
        `Kartu Teratas: ${this.formatCard(game.topCard)} (${COLOR_EMOJIS[game.activeColor]})\n` +
        `👉 Sekarang giliran: @${nextPlayer.jid.split("@")[0]} (${nextPlayer.name}) [Sisa: ${nextPlayer.hand.length} kartu]`
    };
  }

  drawCard(chatId, playerJid) {
    const game = this.games.get(chatId);
    if (!game || game.state !== "playing") return { error: "Tidak ada permainan UNO yang aktif." };

    const currentPlayer = game.players[game.currentTurnIndex];
    if (currentPlayer.jid !== playerJid) {
      return { error: `Bukan giliranmu! Giliran @${currentPlayer.jid.split("@")[0]}.` };
    }

    const drawnCards = this.drawFromDeck(game, 1);
    if (drawnCards.length === 0) return { error: "Tumpukan kartu habis!" };

    currentPlayer.hand.push(drawnCards[0]);

    // Advance turn
    game.currentTurnIndex = this.getNextPlayerIndex(game, 1);
    const nextPlayer = game.players[game.currentTurnIndex];

    return {
      success: true,
      drawnCard: drawnCards[0],
      message: `📥 @${currentPlayer.jid.split("@")[0]} mengambil 1 kartu dari deck.\n` +
        `👉 Sekarang giliran: @${nextPlayer.jid.split("@")[0]} (${nextPlayer.name}) [Sisa: ${nextPlayer.hand.length} kartu]`
    };
  }

  drawFromDeck(game, count) {
    const drawn = [];
    for (let i = 0; i < count; i++) {
      if (game.deck.length === 0) {
        if (game.discardPile.length <= 1) break;
        const top = game.discardPile.pop();
        game.deck = this.shuffle(game.discardPile);
        game.discardPile = [top];
      }
      if (game.deck.length > 0) {
        drawn.push(game.deck.pop());
      }
    }
    return drawn;
  }

  getNextPlayerIndex(game, step = 1) {
    const total = game.players.length;
    let idx = (game.currentTurnIndex + (step * game.direction)) % total;
    if (idx < 0) idx += total;
    return idx;
  }

  renderBoard(chatId) {
    const game = this.games.get(chatId);
    if (!game) return "Tidak ada sesi UNO di chat ini. Ketik `!uno mulai`!";

    if (game.state === "lobby") {
      let msg = `🎴 *LOBBY UNO KELAS 7AI* 🎴\n\n` +
        `👑 Host: ${game.host.name}\n` +
        `👥 Daftar Pemain (${game.players.length}/6):\n`;
      game.players.forEach((p, i) => {
        msg += `${i + 1}. ${p.name} (@${p.jid.split("@")[0]})\n`;
      });
      msg += `\nKetik \`!uno join\` untuk bergabung atau \`!uno deal\` untuk mulai!`;
      return msg;
    }

    const currentP = game.players[game.currentTurnIndex];
    let msg = `🎴 *STATUS PAPAN UNO 7AI* 🎴\n────────────────────────────\n` +
      `Kartu Teratas: ${this.formatCard(game.topCard)}\n` +
      `Warna Aktif: ${COLOR_EMOJIS[game.activeColor]}\n` +
      `Arah Permainan: ${game.direction === 1 ? "Searah Jarum Jam ↻" : "Berlawanan Jarum Jam ↺"}\n` +
      `Giliran Saat Ini: @${currentP.jid.split("@")[0]} (${currentP.name})\n` +
      `────────────────────────────\n` +
      `👥 *Status Kartu Pemain:*\n`;

    game.players.forEach((p, i) => {
      const isTurn = i === game.currentTurnIndex ? " 👈 (Giliran)" : "";
      msg += `• ${p.name}: *${p.hand.length} kartu*${isTurn}\n`;
    });

    return msg;
  }

  endGame(chatId) {
    if (this.games.has(chatId)) {
      this.games.delete(chatId);
      return true;
    }
    return false;
  }
}

export const uno = new UnoEngine();
export default uno;
