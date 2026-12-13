// qrcode ships no types; these cover the part Rookahead uses.
declare module 'qrcode' {
  interface Code {
    modules: { size: number; get(row: number, col: number): number }
  }
  const QRCode: { create(text: string, opts?: { errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H' }): Code }
  export default QRCode
}
