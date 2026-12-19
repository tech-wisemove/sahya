// Firebase initialization (CDN ES modules, SDK v13.5.1)
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCjx_HxwcCV6KLr3Cpp2soEaUkdhboNezc",
  authDomain: "sahya-315c9.firebaseapp.com",
  projectId: "sahya-315c9",
  storageBucket: "sahya-315c9.firebasestorage.app",
  messagingSenderId: "18858114366",
  appId: "1:18858114366:web:22ec3e9053369cb2f6806f",
  measurementId: "G-WJ3SFJCXBV"
};

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);
