<script>
import api from "@/services/api";
import store from "@/store";
import BusySpinner from "@/components/BusySpinner.vue";

export default {
  name: "LoginPage",
  components: { BusySpinner },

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
      // กำลังขอ OTP (หลังบ้านส่งอีเมล ราว 2 วินาที) แยกจาก fpLoading
      // เพราะขอใหม่จากขั้นยืนยัน OTP ได้ ปุ่มยืนยันจะได้ไม่ขึ้นว่า "กำลังตรวจสอบ..." ผิด ๆ
      fpSending: false,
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
      this.fpSending = true;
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
        this.fpSending = false;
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
          <label for="fpUsercode" class="text-left">รหัสพนักงาน</label>
          <input id="fpUsercode" v-model="fpForm.usercode" type="text" required
            autocomplete="username" placeholder="กรอกรหัสพนักงาน" />
        </div>

        <p v-if="fpError" class="error-msg">{{ fpError }}</p>

        <button type="submit" class="btn-login flex items-center justify-center gap-2"
          :disabled="fpLoading || fpCooldown > 0" :aria-busy="fpSending">
          <template v-if="fpSending"><BusySpinner /> กำลังดำเนินการ...</template>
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
          {{ fpLoading && !fpSending ? "กำลังตรวจสอบ..." : "ยืนยันรหัส OTP" }}
        </button>

        <button type="button" class="btn-link flex items-center justify-center gap-2"
          :disabled="fpLoading || fpCooldown > 0" :aria-busy="fpSending" @click="requestOtp">
          <template v-if="fpSending"><BusySpinner /> กำลังดำเนินการ...</template>
          <template v-else-if="fpCooldown > 0">ขอรหัสใหม่ได้ในอีก {{ fpCooldown }} วินาที</template>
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
          <label for="usercode" class="text-left">รหัสพนักงาน</label>
          <input id="usercode" v-model="form.usercode" type="text" required autocomplete="username"
            placeholder="กรอกรหัสพนักงาน" />
        </div>

        <div class="form-group">
          <label for="password" class="text-left">รหัสผ่าน</label>
          <input id="password" v-model="form.password" type="password" required autocomplete="current-password"
            placeholder="กรอกรหัสผ่าน" />
        </div>

        <p v-if="loginInfo" class="info-msg">{{ loginInfo }}</p>
        <p v-if="loginError" class="error-msg">{{ loginError }}</p>

        <button type="submit" class="btn-login" :disabled="loginLoading">
          {{ loginLoading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ" }}
        </button>

      </form>

      <!-- แยกออกจากฟอร์มล็อกอิน และทำเป็นปุ่มเต็มความกว้าง ให้คนที่ยังไม่มีรหัสผ่านเห็นทันที
           ใช้ปุ่มขอบกรมท่าพื้นขาว เพื่อไม่ให้แย่งความสำคัญกับปุ่มเข้าสู่ระบบ -->
      <div class="first-time">
        <p class="first-time-text">สร้างรหัสผ่านสำหรับการใช้งานครั้งแรก หรือลืมรหัสผ่าน</p>
        <button type="button" class="btn-first-time" @click="openForgot">สร้างรหัสผ่านใหม่</button>
      </div>
    </div>
  </div>
</template>



<style scoped>
/* จานสี (--navy, --gold, --mist, --line) ย้ายไปประกาศส่วนกลางแล้วที่
   src/assets/tailwind.css เพื่อให้ทุกหน้าใช้ชุดเดียวกัน
   ไฟล์นี้จึงเรียกใช้ตัวแปรได้เลยโดยไม่ต้องประกาศซ้ำ
   (ค่าทั้งหมดดูดมาจากพิกเซลจริงในรูปพื้นหลังของหน้านี้) */

/* ── พื้นหลังหน้าล็อกอิน ──
   รูปอยู่ใน src/assets ไม่ใช่ public/ เพื่อให้ webpack เป็นคนสร้าง URL ให้
   ซึ่งจะเติม publicPath (/checkupapp/) ให้เองโดยอัตโนมัติ
   ถ้าวางไว้ใน public/ แล้วเขียน path ตรง ๆ จะได้ 404 เพราะลืม BASE_URL
   (เคยเกิดมาแล้วกับไฟล์แบบฟอร์ม PDF)

   องค์ประกอบในรูป: หัวเรื่องกับมาสคอตอยู่ซ้าย รถอยู่กลาง
   ส่วนฝั่งขวาราว 1 ใน 3 ทำเป็นพื้นขาวไว้สำหรับวางกล่องล็อกอินโดยเฉพาะ
   จึงดันกล่องไปทางขวาบนจอกว้าง ให้ลงล็อกกับพื้นที่ว่างที่เตรียมไว้ */
.login-wrapper {
  position: relative;
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  /* สีพื้นใกล้เคียงกับพื้นรูป กันจอวาบตอนรูปยังโหลดไม่เสร็จ */
  background-color: #eaeff8;
  background-image: url("~@/assets/background_login.png");
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
}

/* จอกว้าง: วางกล่องชิดขวา เว้นระยะจากขอบด้วยหน่วย vw
   เพื่อให้ระยะขยับตามความกว้างจอ ไม่ไปทับรถเมื่อจอแคบลง */
@media (min-width: 1024px) {
  .login-wrapper {
    justify-content: flex-end;
    padding-right: 7vw;
  }
}

/* จอแคบ: background-size: cover จะซูมรูปจนเห็นแค่เสี้ยวกลางภาพ
   องค์ประกอบดูไม่รู้เรื่องอยู่แล้ว จึงใส่ฝ้าขาวทับให้ฟอร์มอ่านชัด
   แล้วถือว่ารูปเป็นพื้นผิวเฉย ๆ ไม่ใช่ภาพที่ต้องมองเห็นรายละเอียด */
@media (max-width: 1023px) {
  .login-wrapper::before {
    content: "";
    position: absolute;
    inset: 0;
    background: rgba(255, 255, 255, 0.78);
  }
}

.login-card {
  /* z-index ให้ลอยเหนือฝ้าขาวของจอแคบ */
  position: relative;
  z-index: 1;
  overflow: hidden;
  background: #fff;
  /* มุมโค้งเท่ากล่องไอคอนในรูป ให้รูปทรงเป็นภาษาเดียวกัน */
  border-radius: 1em;
  border: 1px solid var(--line);
  /* เงาอมน้ำเงินแทนเงาสีเทา เพื่อให้เข้ากับโทนฟ้าของภาพ */
  box-shadow: 0 18px 40px rgba(11, 42, 91, 0.1);
  padding: 2.25em 2em 2em;
  width: 100%;
  max-width: 25em;

  /* ── ปุ่มปรับขนาดทั้งกล่อง ──
     ค่านี้เป็นขนาดฐานของกล่อง และทุกระยะข้างในใช้หน่วย em ซึ่งอิงจากค่านี้
     เปลี่ยนเลขตัวเดียวแล้วกล่อง ตัวอักษร ช่องกรอก ปุ่ม และระยะห่าง
     จะใหญ่หรือเล็กลงพร้อมกันทั้งหมดตามสัดส่วนเดิม
     1rem = ขนาดเดิม | 1.1rem = ใหญ่ขึ้น 10% */
  font-size: 1.1rem;
}

/* แถบทองบางบนหัวกล่อง เป็นจุดเดียวที่ใช้สีทอง
   ดึงสีมาสคอตเข้ามาผูกกับกล่องโดยไม่ต้องใส่สีทองเป็นพื้นที่ใหญ่
   ซึ่งจะแย่งความเด่นกับภาพ */
.login-card::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 4px;
  background: var(--gold);
}

.login-header {
  text-align: center;
  margin-bottom: 2em;
}

.login-header h1 {
  font-size: 1.35em;
  color: var(--navy);
  margin: 0 0 0.25em;
}

.login-subtitle {
  color: #5b6b85;
  font-size: 0.95em;
  margin: 0;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 1.1em;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.3em;
}

.form-group label {
  font-size: 0.85em;
  font-weight: 600;
  color: var(--navy);
}

.form-group input {
  padding: 0.65em 0.75em;
  /* ช่องกรอกใช้พื้นฟ้าอ่อนกับเส้นขอบสีเดียวกับพื้นหลังของภาพ
     แทนเทากลาง ๆ ที่ไม่ได้มาจากไหน */
  background: var(--mist);
  border: 1px solid var(--line);
  border-radius: 0.5em;
  font-size: 0.95em;
  transition: border-color 0.2s, background 0.2s, box-shadow 0.2s;
}

.form-group input:focus {
  outline: none;
  background: #fff;
  border-color: var(--navy);
  box-shadow: 0 0 0 3px rgba(11, 42, 91, 0.12);
}

.error-msg {
  color: #d32f2f;
  font-size: 0.85em;
  margin: 0;
  text-align: center;
}

/* ── ลืมรหัสผ่าน ── */
.info-msg {
  color: #1b5e20;
  background: #edf7ed;
  border: 1px solid #c8e6c9;
  border-radius: 0.4em;
  padding: 0.6em 0.75em;
  font-size: 0.85em;
  margin: 0;
  line-height: 1.5;
}

.hint-msg {
  color: #555;
  font-size: 0.85em;
  margin: 0;
  text-align: center;
}

/* ช่อง OTP ตัวโตและห่าง อ่านง่ายตอนพิมพ์ตาม */
.otp-input {
  text-align: center;
  letter-spacing: 0.6em;
  font-size: 1.4em;
  font-weight: 600;
}

.btn-link {
  background: none;
  border: none;
  color: var(--navy);
  font-size: 0.85em;
  cursor: pointer;
  padding: 0.35em;
  text-decoration: underline;
}

.btn-link:hover:not(:disabled) {
  color: var(--navy-deep);
}

.btn-link:disabled {
  color: #999;
  cursor: not-allowed;
  text-decoration: none;
}

.btn-login {
  padding: 0.75em;
  background: var(--navy);
  color: #fff;
  border: none;
  border-radius: 0.5em;
  font-size: 1em;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s;
  margin-top: 0.5em;
}

.btn-login:hover:not(:disabled) {
  background: var(--navy-deep);
}

.btn-login:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

/* ── ส่วนสร้างรหัสผ่านใหม่ ใต้ฟอร์มล็อกอิน ── */
.first-time {
  margin-top: 1.25em;
  padding-top: 1em;
  border-top: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 0.6em;
}

.first-time-text {
  margin: 0;
  color: var(--navy);
  font-size: 0.9em;
  text-align: center;
}

.btn-first-time {
  padding: 0.7em;
  background: #fff;
  color: var(--navy);
  border: 1.5px solid var(--navy);
  border-radius: 0.5em;
  font-size: 1em;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s, color 0.2s;
}

.btn-first-time:hover {
  background: var(--navy);
  color: #fff;
}

.btn-first-time:focus-visible {
  outline: 2px solid var(--gold);
  outline-offset: 2px;
}
</style>
