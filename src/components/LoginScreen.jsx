import React, { useState } from "react";
import { UserRound } from "lucide-react";
import { supabase } from "../supabase";

export default function LoginScreen() {
  const [email, setEmail] = useState("gustav@example.com");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");

  async function signUp() {
    setMessage("");

    const { error } = await supabase.auth.signUp({
      email,
      password,
    });

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage("Konto skapat. Du kan logga in.");
  }

  async function signIn() {
    setMessage("");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage("Inloggad.");
  }

  return (
    <div className="page">
      <div className="login-layout">
        <div className="hero-card pixel-card">
          <div className="pixel-pill">8-BIT MEAL PLANNER</div>
          <h1>MATPLANERAREN</h1>
          <p>BYGG DITT EGET MATBIBLIOTEK. TAGGA RÄTTER. GENERERA ETT SCHEMA.</p>
        </div>

        <div className="card login-card pixel-card">
          <div className="section-title">
            <div className="icon-bubble">
              <UserRound size={20} />
            </div>
            <div>
              <h2>LOGGA IN</h2>
            </div>
          </div>

          <input
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="E-POST"
          />

          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="LÖSENORD"
          />

          <button className="primary-button full" onClick={signIn}>
            LOGGA IN
          </button>

          <button className="soft-button full" onClick={signUp}>
            SKAPA KONTO
          </button>

          {message && <p className="hint">{message}</p>}
        </div>
      </div>
    </div>
  );
}