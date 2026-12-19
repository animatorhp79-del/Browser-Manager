// Kiểm tra nhanh máy test có ra được endpoint test proxy không (S12).
for (const url of [
  'http://ip-api.com/json?fields=status,message,query,countryCode',
  'https://api.ipify.org?format=json'
]) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) })
    console.log(url, res.status, (await res.text()).slice(0, 200))
  } catch (err) {
    console.log(url, 'ERROR', String(err), err?.cause?.code ?? '')
  }
}
