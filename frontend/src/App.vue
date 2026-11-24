<!--ทำหน้าที่เป็นไฟล์ layout เอาไว้กำหนดวาง header, main content, footer-->

<template>
  <div v-if="isLoading"></div>
  <div v-else>
    <Header v-if="!$route.meta.hideHeaderFooter" />
    <router-view />
    <Footer v-if="!$route.meta.hideHeaderFooter" />
  </div>
</template>

<script>
import Header from "./components/Header.vue";
import Footer from "./components/Footer.vue";
import store from "./store";

export default {
  name: "App",
  components: { Header, Footer },
  computed: {
    user() {
      return store.state.user;
    },
  },
};
</script>

<!--การตกแต่งจากหน้า vue จะแพ้ค่าที่กำหนดไว้ในนี้ ต้องเอาออกแล้วไปตกแต่งในหน้า vue ด้วยตนเอง-->
<style>
#app {
  font-family: Avenir, Helvetica, Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-align: center;
  color: #2c3e50;
}

nav {
  padding: 5px;
}

/* แถบหัว (Header.vue) ค้างอยู่บนจอ เวลาสั่งเลื่อนไปที่จุดใด (scrollIntoView) ให้เว้นที่ไว้ ไม่งั้นแถบหัวจะบัง */
html {
  scroll-padding-top: 6rem;
}


</style>
