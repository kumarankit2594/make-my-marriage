"use client";

import { useState } from "react";
import { LoginIcon } from "./icons";

export function PasswordInput({ newPassword = false, confirm = false } = {}) {
  const id = confirm ? "confirm-password" : "organizer-password";
  const label = confirm ? "password confirmation" : "password";
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <LoginIcon name="lock" className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
      <input
        id={id}
        name={confirm ? "confirmPassword" : "password"}
        type={visible ? "text" : "password"}
        required
        maxLength={128}
        minLength={newPassword ? 12 : 1}
        autoComplete={newPassword ? "new-password" : "current-password"}
        placeholder={confirm ? "Repeat your password" : newPassword ? "At least 12 characters" : "Enter your password"}
        className="h-12 w-full rounded-lg border border-[#e5e9e7] bg-white pr-12 pl-10 shadow-xs placeholder:text-muted/80 focus:border-teal"
      />
      <button
        type="button"
        aria-label={(visible ? "Hide " : "Show ") + label}
        aria-controls={id}
        onClick={() => setVisible(previous => !previous)}
        className="absolute top-1/2 right-1 grid size-10 -translate-y-1/2 place-items-center rounded-md text-muted hover:text-teal"
      >
        <LoginIcon name={visible ? "eyeOff" : "eye"} />
      </button>
    </div>
  );
}
