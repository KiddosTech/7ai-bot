import { CONFIG } from './config.ts';

class AIService {
  baseUrl: string;
  model: string;
  keys: string[];
  currentKeyIndex: number;
  nvidiaBaseUrl: string;
  nvidiaModel: string;
  nvidiaKey: string;
  lastUsedProvider: string;

  constructor() {
    this.baseUrl = CONFIG.AI.BASE_URL.replace(/\/+$/, '');
    this.model = CONFIG.AI.MODEL;
    this.keys = [CONFIG.AI.API_KEY_1, CONFIG.AI.API_KEY_2].filter(k => k && k.trim().length > 0);
    this.currentKeyIndex = 0;

    this.nvidiaBaseUrl = (CONFIG.AI.NVIDIA?.BASE_URL || 'https://integrate.api.nvidia.com/v1').replace(/\/+$/, '');
    this.nvidiaModel = CONFIG.AI.NVIDIA?.MODEL || 'thinkingmachines/inkling-2-mini';
    this.nvidiaKey = (CONFIG.AI.NVIDIA?.API_KEY || '').trim();
    this.lastUsedProvider = this.keys.length > 0 ? `Groq (${this.model})` : (this.nvidiaKey ? `NVIDIA NIM (${this.nvidiaModel})` : 'Belum dikonfigurasi');
  }

  getProviderSummary() {
    return {
      primary: {
        name: 'Groq',
        baseUrl: this.baseUrl,
        model: this.model,
        keysConfigured: this.keys.length
      },
      fallback: {
        name: 'NVIDIA NIM',
        baseUrl: this.nvidiaBaseUrl,
        model: this.nvidiaModel,
        keysConfigured: this.nvidiaKey ? 1 : 0
      },
      lastUsedProvider: this.lastUsedProvider
    };
  }

  /**
   * Get the current active API Key
   */
  getCurrentKey() {
    if (this.keys.length === 0) return null;
    return this.keys[this.currentKeyIndex % this.keys.length];
  }

  /**
   * Rotate to the next available API Key
   */
  rotateKey() {
    if (this.keys.length > 1) {
      const oldIndex = this.currentKeyIndex;
      this.currentKeyIndex = (this.currentKeyIndex + 1) % this.keys.length;
      console.warn(`[AI LOAD-BALANCER] 🔄 Rotasi API Key: Beralih dari Key #${oldIndex + 1} ke Key #${this.currentKeyIndex + 1}`);
    }
  }

  async callProvider(
    baseUrl: string,
    model: string,
    apiKey: string,
    prompt: string,
    userInfo: { name?: string; role?: string }
  ): Promise<string> {
    const endpoint = `${baseUrl}/chat/completions`;
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    };

    const messages = [
      {
        role: 'system',
        content: CONFIG.AI.SYSTEM_PROMPT
      },
      {
        role: 'user',
        content: `Siswa yang bertanya: ${userInfo.name || 'Siswa 7A'} (Role: ${userInfo.role || 'Member'})\nPertanyaan: ${prompt}`
      }
    ];

    const payload = {
      model,
      messages,
      temperature: 0.7,
      max_tokens: 1024
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 35000); // 35s timeout

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HTTP ${response.status} (${response.statusText}): ${errorText}`);
      }

      const data = await response.json();
      const answer = data.choices?.[0]?.message?.content?.trim();

      if (!answer) {
        throw new Error('Format balasan AI tidak valid atau respons kosong.');
      }

      return answer;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Ask AI with automatic key rotation (Groq) and secondary fallback (NVIDIA NIM)
   * @param {string} prompt - The question or prompt from the user
   * @param {object} userInfo - Metadata about the user asking the question
   */
  async askAI(prompt: string, userInfo: { name?: string; role?: string } = {}): Promise<string> {
    if (this.keys.length === 0 && !this.nvidiaKey) {
      console.error('[AI SERVICE] ❌ API Key belum diatur di file .env!');
      return '⚠️ Maaf, API Key AI belum dikonfigurasi di file `.env`. Harap hubungi Admin bot untuk mengisi `AI_API_KEY_1` (Groq) atau `NVIDIA_API_KEY` (NVIDIA NIM).';
    }

    const attempts = Math.min(2, this.keys.length);
    let lastError: any = null;
    const startTime = Date.now();

    for (let attempt = 0; attempt < attempts; attempt++) {
      const activeKey = this.getCurrentKey();
      if (!activeKey) break;
      const keyIndex = (this.currentKeyIndex % this.keys.length) + 1;
      const maskedKey = activeKey.length > 8 ? `${activeKey.slice(0, 4)}...${activeKey.slice(-4)}` : '***';

      console.log(`[AI SERVICE] 🤖 Mengirim prompt ke ${this.model} [Endpoint: ${this.baseUrl}] via Key #${keyIndex} (${maskedKey})`);
      console.log(`[AI SERVICE] 📝 Siswa: ${userInfo.name || 'Siswa 7A'} (${userInfo.role || 'Member'}) | Prompt: "${prompt.length > 60 ? prompt.slice(0, 60) + '...' : prompt}"`);

      try {
        const answer = await this.callProvider(this.baseUrl, this.model, activeKey, prompt, userInfo);
        this.lastUsedProvider = `Groq (${this.model})`;
        const elapsed = Date.now() - startTime;
        console.log(`[AI SERVICE] ✅ Respons Groq diterima dalam ${elapsed}ms (${answer.length} karakter) via Key #${keyIndex}`);
        return answer;
      } catch (err: any) {
        lastError = err;
        console.warn(`[AI SERVICE] ⚠️ Gagal pada Groq Key #${keyIndex}: ${err.message}`);

        // If there's another key available, rotate and try next
        if (this.keys.length > 1 && attempt < attempts - 1) {
          this.rotateKey();
          console.log(`[AI SERVICE] 🔁 Mengaktifkan fallback otomatis ke Key cadangan...`);
          continue;
        }
      }
    }

    // Secondary fallback: NVIDIA NIM (thinkingmachines/inkling-2-mini)
    if (this.nvidiaKey) {
      const maskedNv = this.nvidiaKey.length > 8 ? `${this.nvidiaKey.slice(0, 4)}...${this.nvidiaKey.slice(-4)}` : '***';
      console.log(`[AI SERVICE] 🔁 Fallback ke NVIDIA NIM: ${this.nvidiaModel} (${maskedNv})`);
      try {
        const answer = await this.callProvider(this.nvidiaBaseUrl, this.nvidiaModel, this.nvidiaKey, prompt, userInfo);
        this.lastUsedProvider = `NVIDIA NIM (${this.nvidiaModel})`;
        const elapsed = Date.now() - startTime;
        console.log(`[AI SERVICE] ✅ Respons NVIDIA NIM diterima dalam ${elapsed}ms (${answer.length} karakter)`);
        return answer;
      } catch (err: any) {
        lastError = err;
        console.error(`[AI SERVICE] ❌ Fallback NVIDIA NIM gagal: ${err.message}`);
      }
    }

    const elapsed = Date.now() - startTime;
    console.error(`[AI SERVICE] ❌ Seluruh provider AI gagal diproses (${elapsed}ms):`, lastError?.message);
    return `⚠️ Maaf, layanan AI sedang mengalami gangguan sementara atau limit API tercapai. Silakan coba kembali beberapa saat lagi!\n\n_Detail: ${lastError?.message?.substring(0, 100) || 'Unknown error'}_`;
  }
}

export const aiService = new AIService();
export default aiService;
