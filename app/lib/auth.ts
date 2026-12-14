"use client";

import {currentSession,saveSession,clearSession,refreshUser,sameCurrent} from "./preprod-bridge/session-client";
import {validUser} from "./preprod-bridge/session-core.mjs";
const API_BASE_URL="/api/test-bridge";
type LoginResponse =
  | {
      access_token?: string;
      token?: string;
      user?: any;
      [key: string]: any;
    }
  | null
  | undefined;

// TEST compatibility only. Legacy markers are never used as authentication.
export function setAuthToken(token:string|null){
 if(typeof window==="undefined")return;
 if(token!==currentSession()?.marker)clearSession();
}
export function getAuthToken(){return currentSession()?.marker||null;}
export function clearAuth(){if(typeof window!=="undefined")clearSession();}
export function getStoredUser():any{return currentSession()?.user||null;}
export function setStoredUser(user:any|null){
 if(typeof window==="undefined")return;
 const session=currentSession();
 if(!user){clearSession();return;}
 if(session)refreshUser(session,user);
}

function extractToken(data: LoginResponse): string | null {
  if (!data || typeof data !== "object") return null;

  if (typeof data.access_token === "string" && data.access_token.trim()) {
    return data.access_token;
  }

  if (typeof data.token === "string" && data.token.trim()) {
    return data.token;
  }

  return null;
}

async function parseJsonSafe(res: Response) {
  const text = await res.text();

  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function loginUser(email: string, password: string) {
  const normalizedEmail = String(email || "").trim();
  const normalizedPassword = String(password || "");

  const res = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify({
      email: normalizedEmail,
      password: normalizedPassword,
    }),
  });

  const data = await parseJsonSafe(res);

  if (!res.ok) {
    const detail =
      (data &&
        typeof data === "object" &&
        "detail" in data &&
        String((data as any).detail)) ||
      "Identifiants invalides";

    throw new Error(detail);
  }

  const token = extractToken(data);

  if (!token) {
    throw new Error("Token d'authentification introuvable.");
  }

  const user=data?.user;
  if(!validUser(user)||user.email!==normalizedEmail.toLowerCase()||!/^([a-f0-9]{64})$/.test(token))throw Error("Identité TEST non confirmée.");
  // One atomic browser record. No copying of legacy business data or readable JWT.
  saveSession({marker:token,user});
  return data;
}

export async function registerUser(
  fullName: string,
  email: string,
  password: string
) {
  const res = await fetch(`${API_BASE_URL}/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify({
      full_name: fullName,
      email: String(email || "").trim(),
      password: String(password || ""),
    }),
  });

  const data = await parseJsonSafe(res);

  if (!res.ok) {
    const detail =
      (data &&
        typeof data === "object" &&
        "detail" in data &&
        String((data as any).detail)) ||
      "Erreur lors de l'inscription.";

    throw new Error(detail);
  }

  return data;
}

export async function fetchMe(){
 const session=currentSession();if(!session)return null;
 const res=await fetch(API_BASE_URL+"/auth/me",{headers:{Authorization:"Bearer "+session.marker},credentials:"include",cache:"no-store"});
 if(!sameCurrent(session))return null;
 if(!res.ok){if(res.status===401||res.status===403||res.status===404)clearSession(session);return null;}
 const user=await parseJsonSafe(res);
 if(!sameCurrent(session))return null;
 if(!refreshUser(session,user)){clearSession(session);return null;}
 return user;
}

/**
 * Alias de compatibilité LGD.
 * Certains fichiers existants importent encore `me` depuis "@/lib/auth".
 * On le garde pour éviter toute régression.
 */
export const me = fetchMe;

export async function logoutUser(){
 const session=currentSession();if(!session)return;
 clearSession(session);
 try{await fetch(API_BASE_URL+"/auth/logout",{method:"POST",headers:{Authorization:"Bearer "+session.marker},credentials:"include",cache:"no-store"});}catch{}
}

export function isAuthenticated() {
  return !!getAuthToken();
}
