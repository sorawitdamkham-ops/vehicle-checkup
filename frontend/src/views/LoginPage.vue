<script>
import api from "@/services/api";
import store from "@/store";

export default {
  name: "LoginPage",

  data() {
    return {
      // ── ล็อกอิน ──
      form: { usercode: "", password: "" },
      loginError: "",
      loginInfo: "",
      loginLoading: false,

      // ── เปลี่ยนรหัส ──
      mustChangePassword: false,
      cpForm: { current: "", newPw: "", confirm: "" },
      cpError: "",
      cpLoading: false,

      // ── ลืมรหัสผ่าน ──
      // step: "" = ไม่ได้อยู่ในขั้นตอนนี้ | ask = ขอ OTP | verify = กรอก OTP | reset = ตั้งรหัสใหม่
      fpStep: "",
      fpForm: { usercode: "", otp: "", newPw: "", confirm: "" },
      fpError: "",
      fpInfo: "",
      fpLoading: false,
      fpEmailHint: "",
      fpAttemptsLeft: null,
      fpCooldown: 0,
      fpTimer: null,
    };
  },

  beforeUnmount() {
    this.stopCooldown();
  },

  mounted() {
    // ถ้า login อยู่แล้ว + ต้องเปลี่ยนรหัส → แสดงฟอร์มเปลี่ยนรหัส
    const user = store.state.user;
    if (user && user.must_change_password) {
      this.mustChangePassword = true;
      return;
    }
    // ถ้า login อยู่แล้ว + ไม่ต้องเปลี่ยนรหัส → ไปหน้าหลัก
    if (user) {
      this.goHome();
    }
  },

  methods: {
    goHome() {
      // เหลือ 2 role ซึ่งใช้หน้าหลักเดียวกัน
      this.$router.replace("/admin");
    },

    async handleLogin() {
      this.loginError = "";
      this.loginLoading = true;
      try {
        const res = await api.post("/auth/login", {
          usercode: this.form.usercode.trim(),
          password: this.form.password,
        });

        const user = res.data;
        store.commit("setUser", user);

        // must_change_password ได้มาจาก response ที่ backend ส่งกลับมาให้
        if (user.must_change_password) {
          this.mustChangePassword = true;
        } else {
          this.goHome();
        }
      } catch (err) {
        this.loginError = err.response?.data?.message || "เกิดข้อผิดพลาด กรุณาลองอีกครั้ง";
      } finally {
        this.loginLoading = false;
      }
    },

    // ───── ลืมรหัสผ่าน ─────
    openForgot() {
      this.fpStep = "ask";
      this.fpError = "";
      this.fpInfo = "";
      this.fpEmailHint = "";
      this.fpAttemptsLeft = null;
      // พารหัสที่พิมพ์ค้างไว้ในหน้าล็อกอินมาให้เลย จะได้ไม่ต้องพิมพ์ซ้ำ
      this.fpForm = { usercode: this.form.usercode.trim(), otp: "", newPw: "", confirm: "" };
    },

    closeForgot() {
      this.stopCooldown();
      this.fpStep = "";
      this.fpForm = { usercode: "", otp: "", newPw: "", confirm: "" };
      this.fpError = "";
      this.fpInfo = "";
    },

    // นับถอยหลังปุ่มขอรหัสใหม่ กันกดรัวจนโควตาอีเมลหมด
    startCooldown(seconds) {
      this.stopCooldown();
      this.fpCooldown = seconds;
      this.fpTimer = setInterval(() => {
        this.fpCooldown -= 1;
        if (this.fpCooldown <= 0) this.stopCooldown();
      }, 1000);
    },

    stopCooldown() {
      if (this.fpTimer) clearInterval(this.fpTimer);
      this.fpTimer = null;
      this.fpCooldown = 0;
    },

    async requestOtp() {
      this.fpError = "";
      this.fpInfo = "";

      const usercode = this.fpForm.usercode.trim();
      if (!usercode) {
        this.fpError = "กรุณากรอกรหัสพนักงาน";
        return;
      }

      this.fpLoading = true;
      try {
        const res = await api.post("/auth/forgot-password", { usercode });
        this.fpEmailHint = res.data.email_hint || "";
        this.fpInfo = res.data.message;
        this.fpAttemptsLeft = null;
        this.fpStep = "verify";
        this.startCooldown(60);
      } catch (err) {
        const data = err.response?.data;
        this.fpError = data?.message || "เกิดข้อผิดพลาด กรุณาลองอีกครั้ง";
        if (data?.wait_seconds) this.startCooldown(data.wait_seconds);
      } finally {
        this.fpLoading = false;
      }
    },

    async verifyOtp() {
      this.fpError = "";

      if (!this.fpForm.otp.trim()) {
        this.fpError = "กรุณากรอกรหัส OTP";
        return;
      }

      this.fpLoading = true;
      try {
        await api.post("/auth/verify-otp", {
          usercode: this.fpForm.usercode.trim(),
          otp: this.fpForm.otp.trim(),
        });
        this.fpInfo = "";
        this.fpAttemptsLeft = null;
        this.fpStep = "reset";
        this.stopCooldown();
      } catch (err) {
        const data = err.response?.data;
        this.fpError = data?.message || "เกิดข้อผิดพลาด กรุณาลองอีกครั้ง";
        this.fpAttemptsLeft = data?.attempts_left ?? null;
      } finally {
        this.fpLoading = false;
      }
    },

    async submitNewPassword() {
      this.fpError = "";

      if (this.fpForm.newPw !== this.fpForm.confirm) {
        this.fpError = "รหัสผ่านใหม่ไม่ตรงกัน";
        return;
      }
      if (this.fpForm.newPw.length < 8) {
        this.fpError = "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร";
        return;
      }

      this.fpLoading = true;
      try {
        await api.post("/auth/reset-password", {
          new_password: this.fpForm.newPw,
          confirm_password: this.fpForm.confirm,
        });

        // กลับไปหน้าล็อกอิน พร้อมเติมรหัสพนักงานไว้ให้
        const usercode = this.fpForm.usercode.trim();
        this.closeForgot();
        this.form.usercode = usercode;
        this.form.password = "";
        this.loginError = "";
        this.loginInfo = "ตั้งรหัสผ่านใหม่เรียบร้อย กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่";
      } catch (err) {
        const data = err.response?.data;
        this.fpError = data?.message || "เกิดข้อผิดพลาด กรุณาลองอีกครั้ง";
        // หมดเวลายืนยันตัวตน ต้องเริ่มใหม่ตั้งแต่ขอ OTP
        if (data?.code === "VERIFY_EXPIRED") this.fpStep = "ask";
      } finally {
        this.fpLoading = false;
      }
    },

    async handleChangePassword() {
      this.cpError = "";

      if (this.cpForm.newPw !== this.cpForm.confirm) {
        this.cpError = "รหัสผ่านใหม่ไม่ตรงกัน";
        return;
      }
      if (this.cpForm.newPw.length < 8) {
        this.cpError = "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร";
        return;
      }

      this.cpLoading = true;
      try {
        await api.post("/auth/change-password", {
          current_password: this.cpForm.current,
          new_password: this.cpForm.newPw,
          confirm_password: this.cpForm.confirm,
        });

        // อัปเดต store
        const user = { ...store.state.user, must_change_password: false };
        store.commit("setUser", user);
        this.mustChangePassword = false;

        this.goHome();
      } catch (err) {
        this.cpError = err.response?.data?.message || "เกิดข้อผิดพลาด กรุณาลองอีกครั้ง";
      } finally {
        this.cpLoading = false;
      }
    },
  },
};
</script>

<template>
  <!-- ── หน้าลืมรหัสผ่าน (3 จังหวะในหน้าเดียว) ───────── -->
  <div v-if="fpStep" class="login-wrapper">
    <div class="login-card">
      <div class="login-header">
        <h1>สร้างรหัสผ่านครั้งแรก หรือลืมรหัสผ่าน</h1>
        <p class="login-subtitle">
          <template v-if="fpStep === 'ask'">กรอกรหัสพนักงานเพื่อรับรหัส OTP ทางอีเมล</template>
          <template v-else-if="fpStep === 'verify'">กรอกรหัส OTP ที่ส่งไปทางอีเมล</template>
          <template v-else>ตั้งรหัสผ่านใหม่</template>
        </p>
      </div>

      <!-- จังหวะ 1: ขอ OTP -->
      <form v-if="fpStep === 'ask'" @submit.prevent="requestOtp" class="login-form">
        <div class="form-group">
          <label for="fpUsercode">รหัสพนักงาน</label>
          <input id="fpUsercode" v-model="fpForm.usercode" type="text" required
            autocomplete="username" placeholder="กรอกรหัสพนักงาน" />
        </div>

        <p v-if="fpError" class="error-msg">{{ fpError }}</p>

        <button type="submit" class="btn-login" :disabled="fpLoading || fpCooldown > 0">
          <template v-if="fpLoading">กำลังส่ง...</template>
          <template v-else-if="fpCooldown > 0">ขอรหัสใหม่ได้ในอีก {{ fpCooldown }} วินาที</template>
          <template v-else>ส่งรหัส OTP</template>
        </button>

        <button type="button" class="btn-link" @click="closeForgot">ย้อนกลับไปหน้าเข้าสู่ระบบ</button>
      </form>

      <!-- จังหวะ 2: กรอก OTP -->
      <form v-else-if="fpStep === 'verify'" @submit.prevent="verifyOtp" class="login-form">
        <p v-if="fpInfo" class="info-msg">{{ fpInfo }}</p>
        <p v-if="fpEmailHint" class="hint-msg">ส่งไปที่ <b>{{ fpEmailHint }}</b></p>

        <div class="form-group">
          <label for="fpOtp">รหัส OTP (6 หลัก)</label>
          <input id="fpOtp" v-model="fpForm.otp" type="text" inputmode="numeric" maxlength="6"
            required autocomplete="one-time-code" placeholder="000000" class="otp-input" />
        </div>

        <p v-if="fpError" class="error-msg">
          {{ fpError }}
          <template v-if="fpAttemptsLeft !== null && fpAttemptsLeft > 0">
            (เหลืออีก {{ fpAttemptsLeft }} ครั้ง)
          </template>
        </p>

        <button type="submit" class="btn-login" :disabled="fpLoading">
          {{ fpLoading ? "กำลังตรวจสอบ..." : "ยืนยันรหัส OTP" }}
        </button>

        <button type="button" class="btn-link" :disabled="fpLoading || fpCooldown > 0"
          @click="requestOtp">
          <template v-if="fpCooldown > 0">ขอรหัสใหม่ได้ในอีก {{ fpCooldown }} วินาที</template>
          <template v-else>ไม่ได้รับรหัส ขอใหม่อีกครั้ง</template>
        </button>

        <button type="button" class="btn-link" @click="closeForgot">ยกเลิก</button>
      </form>

      <!-- จังหวะ 3: ตั้งรหัสใหม่ -->
      <form v-else @submit.prevent="submitNewPassword" class="login-form">
        <p class="info-msg">ยืนยันตัวตนเรียบร้อย กรุณาตั้งรหัสผ่านใหม่</p>

        <div class="form-group">
          <label for="fpNewPw">รหัสผ่านใหม่ (อย่างน้อย 8 ตัว)</label>
          <input id="fpNewPw" v-model="fpForm.newPw" type="password" required minlength="8"
            autocomplete="new-password" />
        </div>
        <div class="form-group">
          <label for="fpConfirm">ยืนยันรหัสผ่านใหม่</label>
          <input id="fpConfirm" v-model="fpForm.confirm" type="password" required minlength="8"
            autocomplete="new-password" />
        </div>

        <p v-if="fpError" class="error-msg">{{ fpError }}</p>

        <button type="submit" class="btn-login" :disabled="fpLoading">
          {{ fpLoading ? "กำลังบันทึก..." : "บันทึกรหัสผ่านใหม่" }}
        </button>

        <button type="button" class="btn-link" @click="closeForgot">ยกเลิก</button>
      </form>
    </div>
  </div>

  <!-- ── หน้าเปลี่ยนรหัสผ่าน ─────────────────────────── -->
  <div v-else-if="mustChangePassword" class="login-wrapper">
    <div class="login-card">
      <div class="login-header">
        <h1>เปลี่ยนรหัสผ่าน</h1>
        <p class="login-subtitle">กรุณาตั้งรหัสผ่านใหม่ก่อนใช้งานระบบ</p>
      </div>

      <form @submit.prevent="handleChangePassword" class="login-form">
        <div class="form-group">
          <label for="currentPw">รหัสผ่านปัจจุบัน</label>
          <input id="currentPw" v-model="cpForm.current" type="password" required autocomplete="current-password" />
        </div>
        <div class="form-group">
          <label for="newPw">รหัสผ่านใหม่ (อย่างน้อย 8 ตัว)</label>
          <input id="newPw" v-model="cpForm.newPw" type="password" required minlength="8" autocomplete="new-password" />
        </div>
        <div class="form-group">
          <label for="confirmPw">ยืนยันรหัสผ่านใหม่</label>
          <input id="confirmPw" v-model="cpForm.confirm" type="password" required minlength="8"
            autocomplete="new-password" />
        </div>

        <p v-if="cpError" class="error-msg">{{ cpError }}</p>

        <button type="submit" class="btn-login" :disabled="cpLoading">
          {{ cpLoading ? "กำลังบันทึก..." : "บันทึกรหัสผ่านใหม่" }}
        </button>
      </form>
    </div>
  </div>

  <!-- ── หน้าล็อกอิน ─────────────────────────────────── -->
  <div v-else class="login-wrapper">
    <div class="login-card">
      <div class="login-header">
        <h1>ระบบตรวจสภาพยานพาหนะ</h1>
        <p class="login-subtitle">เข้าสู่ระบบ</p>
      </div>

      <form @submit.prevent="handleLogin" class="login-form">
        <div class="form-group">
          <label for="usercode">รหัสผู้ใช้</label>
          <input id="usercode" v-model="form.usercode" type="text" required autocomplete="username"
            placeholder="กรอกรหัสผู้ใช้" />
        </div>

        <div class="form-group">
          <label for="password">รหัสผ่าน</label>
          <input id="password" v-model="form.password" type="password" required autocomplete="current-password"
            placeholder="กรอกรหัสผ่าน" />
        </div>

        <p v-if="loginInfo" class="info-msg">{{ loginInfo }}</p>
        <p v-if="loginError" class="error-msg">{{ loginError }}</p>

        <button type="submit" class="btn-login" :disabled="loginLoading">
          {{ loginLoading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ" }}
        </button>

        <button type="button" class="btn-link" @click="openForgot">สร้างรหัสผ่านครั้งแรก หรือลืมรหัสผ่าน</button>
      </form>
    </div>
  </div>
</template>



<style scoped>
.login-wrapper {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #1e3a5f 0%, #2d6a9f 100%);
  padding: 1rem;
}

.login-card {
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.18);
  padding: 2.5rem 2rem;
  width: 100%;
  max-width: 400px;
}

.login-header {
  text-align: center;
  margin-bottom: 2rem;
}

.login-header h1 {
  font-size: 1.35rem;
  color: #1e3a5f;
  margin: 0 0 0.25rem;
}

.login-subtitle {
  color: #666;
  font-size: 0.95rem;
  margin: 0;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.form-group label {
  font-size: 0.85rem;
  font-weight: 600;
  color: #333;
}

.form-group input {
  padding: 0.65rem 0.75rem;
  border: 1px solid #ccc;
  border-radius: 6px;
  font-size: 0.95rem;
  transition: border-color 0.2s;
}

.form-group input:focus {
  outline: none;
  border-color: #2d6a9f;
  box-shadow: 0 0 0 2px rgba(45, 106, 159, 0.15);
}

.error-msg {
  color: #d32f2f;
  font-size: 0.85rem;
  margin: 0;
  text-align: center;
}

/* ── ลืมรหัสผ่าน ── */
.info-msg {
  color: #1b5e20;
  background: #edf7ed;
  border: 1px solid #c8e6c9;
  border-radius: 6px;
  padding: 0.6rem 0.75rem;
  font-size: 0.85rem;
  margin: 0;
  line-height: 1.5;
}

.hint-msg {
  color: #555;
  font-size: 0.85rem;
  margin: 0;
  text-align: center;
}

/* ช่อง OTP ตัวโตและห่าง อ่านง่ายตอนพิมพ์ตาม */
.otp-input {
  text-align: center;
  letter-spacing: 0.6rem;
  font-size: 1.4rem;
  font-weight: 600;
}

.btn-link {
  background: none;
  border: none;
  color: #2d6a9f;
  font-size: 0.85rem;
  cursor: pointer;
  padding: 0.35rem;
  text-decoration: underline;
}

.btn-link:hover:not(:disabled) {
  color: #1e4f7a;
}

.btn-link:disabled {
  color: #999;
  cursor: not-allowed;
  text-decoration: none;
}

.btn-login {
  padding: 0.7rem;
  background: #2d6a9f;
  color: #fff;
  border: none;
  border-radius: 6px;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s;
  margin-top: 0.5rem;
}

.btn-login:hover:not(:disabled) {
  background: #1e4f7a;
}

.btn-login:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}
</style>
