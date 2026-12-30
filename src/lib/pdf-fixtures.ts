function escapePdf(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function assemble(objects: string[]): Uint8Array {
  let body = "%PDF-1.4\n";
  const offsets = [0];
  for (const object of objects) {
    offsets.push(body.length);
    body += object;
  }
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    body += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(body);
}

export function textPdf(lines: string[]): Uint8Array {
  const content = ["BT", "/F1 11 Tf", "50 760 Td", "14 TL"];
  for (const line of lines) content.push(`(${escapePdf(line)}) Tj`, "T*");
  content.push("ET");
  const stream = content.join("\n");
  return assemble([
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
    `4 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream endobj\n`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
  ]);
}

export function formPdf(index: number): Uint8Array {
  return textPdf([
    "Federal Competition complaint form",
    `Portal reference: PDF-${String(index).padStart(4, "0")}`,
    `Name of complainant: Ada Example ${index}`,
    `Complainant email: ada${index}@example.test`,
    "Complainant phone: 08030000000",
    "Complainant address: 1 Sample Street, Abuja",
    `Company name: Example Retail ${index} Ltd`,
    "Company email: care@example-retail.test",
    "Company address: 14 Sample Market Road, Enugu",
    "Sector: E-commerce and retail",
    "Date received: 26/12/2026",
    "Complaint details:",
    `A paid item number ${index} was not delivered and the shop will not answer calls.`,
    "The complainant wants a refund or delivery of the item.",
  ]);
}

export function letterPdf(index: number): Uint8Array {
  return textPdf([
    "Dear Complaints Desk,",
    `I am writing about a delayed refund. My name is Bola Letter ${index}.`,
    `The company is Sample Bank ${index} Ltd.`,
    "They took the money on 20 December and have not replied.",
    "Please help me get the refund.",
  ]);
}

export function scannedPdf(): Uint8Array {
  const image = "\x00\x00\x00";
  return assemble([
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >> endobj\n",
    "4 0 obj << /Length 32 >> stream\nq 200 0 0 200 0 0 cm /Im1 Do Q\nendstream endobj\n",
    `5 0 obj << /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length 3 >> stream\n${image}\nendstream endobj\n`,
  ]);
}

export function encryptedPdf(): Uint8Array {
  const plain = new TextDecoder().decode(formPdf(1));
  return new TextEncoder().encode(
    plain.replace(
      "trailer << /Size",
      "trailer << /Encrypt << /Filter /Standard /V 1 /R 2 /O (xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx) /U (yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy) /P -4 >> /Size",
    ),
  );
}
