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

nav a {
  font-weight: bold;
  color: #2c3e50;
}

nav a.router-link-exact-active {
  color: #42b983;
}
</style>
