/**
 * AAMVA DL/ID barcode parser
 * Spec: https://www.aamva.org/identity/drivers-license-id-card-standard
 * PDF417 barcodes on US/Canada driver licenses follow this standard.
 */

const FIELD_MAP = {
  DAA: "fullName",
  DAB: "lastName",
  DAC: "firstName",
  DAD: "middleName",
  DAE: "nameSuffix",
  DAF: "namePrefix",
  DAG: "address",
  DAH: "address2",
  DAI: "city",
  DAJ: "state",
  DAK: "zip",
  DAL: "address",      // older spec
  DAM: "city",         // older spec
  DAN: "state",        // older spec
  DAO: "zip",          // older spec
  DAQ: "licenseNumber",
  DAR: "vehicleClass",
  DAS: "restrictions",
  DAT: "endorsements",
  DAU: "height",
  DAV: "weight",
  DAW: "weight",
  DAX: "eyeColor",
  DAY: "eyeColor",
  DAZ: "hairColor",
  DBA: "expiryDate",
  DBB: "dob",
  DBC: "sex",
  DBD: "issueDate",
  DBE: "issueDate",
  DBF: "renewalDate",
  DBG: "country",
  DBH: "domestic",
  DBI: "socialSecurity",
  DBJ: "akaLastName",
  DBK: "akaFirstName",
  DBL: "akaMiddleName",
  DBM: "inventoryControl",
  DBN: "akaFullName",
  DBO: "akaLastName2",
  DBP: "akaFirstName2",
  DBQ: "akaMiddleName2",
  DBR: "akaNameSuffix",
  DBS: "akaNameSuffix2",
  DCA: "vehicleClass",
  DCB: "restrictions",
  DCD: "endorsements",
  DCE: "weightRange",
  DCF: "documentDiscriminator",
  DCG: "country",
  DCH: "federalCommercial",
  DCI: "placeOfBirth",
  DCJ: "auditInfo",
  DCK: "inventoryControl",
  DCL: "race",
  DCM: "standardVehicleClass",
  DCN: "standardEndorsement",
  DCO: "standardRestriction",
  DCP: "jurisdictionVehicleClassDesc",
  DCQ: "jurisdictionEndorsementDesc",
  DCR: "jurisdictionRestrictionDesc",
  DCS: "lastName",
  DCT: "firstName",
  DCU: "nameSuffix",
  DDH: "underEighteenUntil",
  DDI: "underTwentyOneUntil",
  DDJ: "underTwentyOneUntil2",
  DDK: "organDonor",
  DDL: "veteran",
  ZAA: "customA",
  ZAB: "customB",
  ZAC: "customC",
};

function formatDate(raw) {
  if (!raw || raw.length < 8) return raw;
  // MMDDYYYY or YYYYMMDD
  if (raw.length === 8) {
    const isMMDD = parseInt(raw.slice(0, 2)) <= 12;
    if (isMMDD) {
      // MMDDYYYY
      return `${raw.slice(0, 2)}/${raw.slice(2, 4)}/${raw.slice(4, 8)}`;
    } else {
      // YYYYMMDD
      return `${raw.slice(4, 6)}/${raw.slice(6, 8)}/${raw.slice(0, 4)}`;
    }
  }
  return raw;
}

function formatZip(raw) {
  if (!raw) return raw;
  const clean = raw.replace(/\D/g, "");
  if (clean.length === 9) return `${clean.slice(0, 5)}-${clean.slice(5)}`;
  return clean.slice(0, 5);
}

function formatHeight(raw) {
  if (!raw) return raw;
  // Usually in inches e.g. "509" = 5'9" or "072" cm
  const num = parseInt(raw);
  if (!isNaN(num)) {
    if (num > 100) {
      // imperial inches style: 509 -> 5'9"
      const feet = Math.floor(num / 100);
      const inches = num % 100;
      return `${feet}'${inches}" (${Math.round(num * 0.0254 * 100) / 100}m)`;
    }
    // cm
    return `${num} cm`;
  }
  return raw;
}

function formatSex(raw) {
  const map = { "1": "Male", "2": "Female", "9": "Not Specified", "M": "Male", "F": "Female", "U": "Unknown" };
  return map[raw] || raw;
}

export function parseAAMVA(raw) {
  if (!raw || typeof raw !== "string") return null;

  const data = {};

  // Extract subfile entries — each field is a 3-char code followed by value, terminated by \n or \r
  const lines = raw.split(/[\n\r]+/);
  for (const line of lines) {
    if (line.length < 3) continue;
    const code = line.slice(0, 3);
    const value = line.slice(3).trim();
    const field = FIELD_MAP[code];
    if (field && value) {
      data[field] = value;
    }
  }

  // Parse full name — AAMVA uses "LAST,FIRST,MIDDLE" in DAA
  if (data.fullName && !data.lastName) {
    const parts = data.fullName.split(",");
    if (parts.length >= 1) data.lastName  = parts[0]?.trim();
    if (parts.length >= 2) data.firstName = parts[1]?.trim();
    if (parts.length >= 3) data.middleName = parts[2]?.trim();
  }

  // Prefer DCS/DCT (newer spec) over DAB/DAC
  if (!data.lastName  && data.DCS) data.lastName  = data.DCS;
  if (!data.firstName && data.DCT) data.firstName = data.DCT;

  // Format fields
  if (data.dob)       data.dob       = formatDate(data.dob);
  if (data.expiryDate) data.expiryDate = formatDate(data.expiryDate);
  if (data.issueDate) data.issueDate = formatDate(data.issueDate);
  if (data.zip)       data.zip       = formatZip(data.zip);
  if (data.height)    data.height    = formatHeight(data.height);
  if (data.sex)       data.sex       = formatSex(data.sex);

  // Build full address
  const addrParts = [data.address, data.address2].filter(Boolean);
  data.fullAddress = addrParts.join(", ");
  data.cityStateZip = [data.city, data.state, data.zip].filter(Boolean).join(", ");

  return data;
}
