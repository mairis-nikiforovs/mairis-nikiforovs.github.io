import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-app.js";
import {
  getDatabase, ref, onValue, runTransaction
} from "https://www.gstatic.com/firebasejs/10.7.0/firebase-database.js";

const app = initializeApp({
  apiKey: "AIzaSyAAoCC_sfhL8-FAXlzrGspFTFscF2QPfD0",
  authDomain: "charity-d9975.firebaseapp.com",
  databaseURL: "https://charity-d9975-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "charity-d9975",
  storageBucket: "charity-d9975.appspot.com",
  messagingSenderId: "849116577372",
  appId: "1:849116577372:web:2df42d50e78bb863c37099"
}, "saderam");

const database = getDatabase(app);
export const gameRef = ref(database, "saderam/game");
export const connectionRef = ref(database, ".info/connected");
export { onValue, runTransaction };
