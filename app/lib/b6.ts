export async function b6(op:"exchange"|"activate"|"login"|"dashboard"|"expire", body:Record<string,string>={}) {
  const r=await fetch("/api/b6",{method:"POST",credentials:"same-origin",referrerPolicy:"same-origin",
    cache:"no-store",redirect:"error",headers:{"Content-Type":"application/json"},body:JSON.stringify({op,...body})});
  const data=await r.json();
  if(!r.ok) throw new Error(data.detail || "Étape refusée. Ouvre une nouvelle session B.6.");
  return data;
}
