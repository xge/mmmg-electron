import {createApp} from "vue";
import {createRouter, createWebHashHistory, createWebHistory} from "vue-router";
import "./style.scss";
import App from "./App.vue";

import Picker from "./components/dataset/Picker.vue";
import Visualization from "./components/vis/Visualization.vue";

const routes = [
  {path: "/", component: Picker},
  {path: "/vis", component: Visualization}
];

const router = createRouter({
  history: import.meta.env.IS_ELECTRON ? createWebHashHistory() : createWebHistory(),
  routes: routes
});

const app = createApp(App);
app.use(router);
app.mount("#app");
