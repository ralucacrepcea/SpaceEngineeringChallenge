// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyCIMWfYFDtmQ0VcCd9Gcb4eo4lukXZYodI",
  authDomain: "spaceengineeringchallenge.firebaseapp.com",
  projectId: "spaceengineeringchallenge",
  storageBucket: "spaceengineeringchallenge.firebasestorage.app",
  messagingSenderId: "45731512584",
  appId: "1:45731512584:web:0801466b1972c457122cbd",
  measurementId: "G-MQFSL13HW7"
};

// Initialize Firebase
// ✅ Initializează aplicația Firebase
const app = initializeApp(firebaseConfig);

// ✅ Exportează auth și db pentru a fi importate din alte fișiere
export const auth = getAuth(app);
export const db = getFirestore(app);