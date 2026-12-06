/**
 * Boiler state, error, warning and information codes for the Centrometal BioTec-L,
 * taken from the manufacturer's "Tehničke upute — Opis i korištenje regulacije kotla
 * BioTec-L" (TU-R-BT-L-11-2025, software v2.46), sections 5 "Stanja rada" and
 * 6.1 "Popis i uklanjanje grešaka / upozorenja".
 * English texts are translations of the Croatian originals.
 */

export const MANUALS = [
    {
        id: "control",
        url: "https://www.centrometal.hr/_SHOP/files/products/BioTec-L/HR/BioTec-L-regulacija-HR.pdf?id=19560",
    },
    {
        id: "boiler",
        url: "https://www.centrometal.hr/_SHOP/files/products/BioTec-L/HR/BioTec-L-kotao-HR.pdf?id=23530",
    },
] as const;

type Text = { en: string; hr: string };
type Lang = keyof Text;

export const STATE_CODES: Record<string, Text> = {
    OFF: { en: "Boiler off", hr: "Kotao je ugašen" },
    S0: { en: "Ignition 1/3 — fan at full speed", hr: "Potpala 1/3 — ventilator radi max. brzinom" },
    S1: { en: "Ignition 2/3 — waiting for flue gas above 50 °C", hr: "Potpala 2/3 — čeka se temperatura dimnih plinova > 50 °C" },
    SP1: { en: "Stabilisation — positioning primary/secondary air", hr: "Stabilizacija — namještanje primara/sekundara" },
    SP2: { en: "Stabilisation — fire is establishing", hr: "Stabilizacija — razgaranje" },
    SD4: { en: "Setting air flaps for power level D4", hr: "Namještanje krilaca za snagu D4" },
    D4: { en: "Running — full power (4 °C or more below setpoint)", hr: "Rad — puna snaga (4 °C ili više ispod zadane)" },
    D3: { en: "Running — power level 3 (3 °C below setpoint)", hr: "Rad — snaga 3 (3 °C ispod zadane)" },
    D2: { en: "Running — power level 2 (2 °C below setpoint)", hr: "Rad — snaga 2 (2 °C ispod zadane)" },
    D1: { en: "Running — power level 1 (1 °C below setpoint)", hr: "Rad — snaga 1 (1 °C ispod zadane)" },
    DOP0: { en: "Top door open", hr: "Gornja vrata kotla su otvorena" },
    DIF1: {
        en: "Stopping — setpoint reached, firebox too cold or flue gas too hot",
        hr: "Gašenje — postignuta temperatura kotla, preniska temp. ložišta ili previsoka temp. dimnih plinova",
    },
    DIF2: {
        en: "Waiting for the boiler to cool below setpoint minus differential",
        hr: "Čeka se pad temperature kotla ispod zadane umanjene za diferencu",
    },
    DIF3: { en: "Purging while waiting for the boiler to cool", hr: "Propuhivanje dok se čeka pad temperature kotla" },
    DIF4: { en: "Restarting — positioning primary/secondary air", hr: "Start kotla — namještanje primara/sekundara" },
    GLW1: { en: "Stopping to keep the embers", hr: "Gašenje kotla zbog čuvanja žara" },
    GLW2: { en: "Keeping embers — wood is used up", hr: "Čuvanje žara — gorivo je potrošeno" },
    GLW3: { en: "Purging the embers", hr: "Propuhivanje žara" },
    GLW4: {
        en: "Intervention mode — air adjustment without lambda probe",
        hr: "Interventni rad — namještanje primara/sekundara bez lambda sonde",
    },
    OFF1: { en: "Shutting down", hr: "Gašenje nakon kojeg kotao ide u OFF" },
    "PF-ON": { en: "Restarting automatically after a power failure", hr: "Automatski start nakon nestanka struje" },
};

export const POWER_FAIL_NOTE: Text = { en: "after a power failure", hr: "nakon nestanka struje" };

export const ERROR_CODES: Record<string, Text> = {
    E1: { en: "Domestic hot water sensor — DHW pump (P2) does not run", hr: "Osjetnik sanitarne vode — pumpa PTV (P2) ne radi" },
    E2: { en: "Buffer tank sensor (top) — boiler runs normally", hr: "Osjetnik akumulacijskog spremnika (gore) — kotao radi normalno" },
    E3: { en: "Buffer tank sensor (bottom) — intervention mode", hr: "Osjetnik akumulacijskog spremnika (dolje) — interventni način rada" },
    E4: { en: "Flue gas sensor — intervention mode", hr: "Osjetnik dimnih plinova — interventni način rada" },
    E5: { en: "Outdoor temperature sensor — boiler runs normally", hr: "Osjetnik vanjske temperature — kotao radi normalno" },
    E6: { en: "Flow sensor — boiler runs normally", hr: "Osjetnik polaznog voda — kotao radi normalno" },
    E7: { en: "Return sensor — boiler goes OFF", hr: "Osjetnik povratnog voda — kotao ide u OFF" },
    E8: { en: "Boiler sensor — boiler goes OFF", hr: "Osjetnik kotla — kotao ide u OFF" },
    E9: { en: "Unknown boiler power — boiler cannot start", hr: "Nepoznata snaga kotla — kotao se ne može pokrenuti" },
    E10: { en: "Fan fault (or safety thermostat tripped) — boiler goes OFF", hr: "Greška ventilatora (ili sigurnosni termostat) — kotao ide u OFF" },
    E12: { en: "Communication fault with the main board", hr: "Greška komunikacije s matičnom pločom" },
    E13: { en: "Communication fault with the sensor board", hr: "Greška komunikacije s pločom senzora" },
    E14: { en: "Lambda probe fault — intervention mode", hr: "Greška lambda sonde — interventni način rada" },
    E16: { en: "Communication fault with CM2K (circuits 1+ and 2+)", hr: "Greška komunikacije s CM2K (1+ i 2+)" },
    E17: { en: "Flow sensor, CM2K circuit 1+", hr: "Osjetnik CM2K, 1+ krug" },
    E18: { en: "Room corrector, CM2K circuit 1+ — its pump follows the heating curve", hr: "Korektor CM2K, 1+ krug — pumpa kruga radi prema krivulji grijanja" },
    E19: { en: "Flow sensor, CM2K circuit 2+ — its pump does not run", hr: "Osjetnik CM2K, 2+ krug — pumpa kruga ne radi" },
    E20: { en: "Room corrector, CM2K circuit 2+ — its pump follows the heating curve", hr: "Korektor CM2K, 2+ krug — pumpa kruga radi prema krivulji grijanja" },
    E21: { en: "Firebox sensor — intervention mode", hr: "Osjetnik ložišta — interventni način rada" },
    E24: { en: "Room corrector fault — boiler runs normally", hr: "Greška sobnog korektora — kotao radi normalno" },
    E26: { en: "Firebox sensor disconnected — intervention mode", hr: "Osjetnik ložišta otkačen — interventni način rada" },
    E27: { en: "Hydraulic separator sensor — boiler runs normally", hr: "Osjetnik hidrauličke skretnice — kotao radi normalno" },
    E29: { en: "Communication fault with the WiFi box — boiler runs normally", hr: "Greška komunikacije s WiFi — kotao radi normalno" },
};

export const WARNING_CODES: Record<string, Text> = {
    W1: { en: "Factory settings restored", hr: "Postavljene tvorničke postavke" },
    W2: { en: "Flue gas temperature high — close the top door", hr: "Temperatura dimnih plinova visoka — zatvorite gornja vrata" },
    W3: { en: "Fan protection — fan slowed or stopped, flue gas too hot", hr: "Zaštita ventilatora — ventilator usporen ili ugašen zbog previsoke temp. dimnih plinova" },
    W4: { en: "Intervention mode — running without the firebox sensor", hr: "Interventni rad — bez osjetnika ložišta" },
    W5: { en: "Intervention mode — running without the lambda probe", hr: "Interventni rad — bez lambda sonde" },
    W6: { en: "Intervention mode — running without the flue gas sensor", hr: "Interventni rad — bez osjetnika dimnih plinova" },
    W7: { en: "Intervention mode — running without the fan speed sensor", hr: "Interventni rad — bez brojača okretaja ventilatora" },
    W8: { en: "Ignition failed, try again", hr: "Potpala nije uspjela, pokušajte ponovno" },
    W9: { en: "Fan switched off, flue gas too hot — close the top door", hr: "Ventilator ugašen, visoka temp. dima — zatvorite gornja vrata" },
    W10: { en: "Low return temperature — risk of condensation in the boiler", hr: "Niska temperatura povrata — opasnost od kondenzacije u kotlu" },
    W11: { en: "Out of fuel", hr: "Nema goriva" },
    W12: {
        en: "Low buffer tank temperature — below the set temperature that allows the heating pumps to run",
        hr: "Niska temperatura akumulacijskog spremnika — niža od podešene iznad koje je dozvoljen rad pumpi grijanja",
    },
};

export const INFO_CODES: Record<string, Text> = {
    I1: { en: "Stopped during ignition", hr: "Gašenje u potpali" },
    I2: { en: "Ignition continued automatically", hr: "Automatski nastavak potpale" },
    I3: { en: "Poor ignition — combustion may be incomplete", hr: "Loša potpala — moguće loše izgaranje" },
    I4: { en: "Stopped during stabilisation", hr: "Gašenje u razgaranju" },
    I5: { en: "Power returned after a power failure", hr: "Dolazak struje (nestanak struje)" },
    I6: { en: "Embers kept after a power failure", hr: "Žar nakon dolaska struje" },
    I7: { en: "Shut down after a power failure", hr: "Gašenje nakon dolaska struje" },
};

export const CODE_GROUPS = [
    { id: "states", codes: STATE_CODES },
    { id: "errors", codes: ERROR_CODES },
    { id: "warnings", codes: WARNING_CODES },
    { id: "info", codes: INFO_CODES },
] as const;

function pick(text: Text, language: string): string {
    const lang: Lang = language.startsWith("hr") ? "hr" : "en";
    return text[lang];
}

export function codeText(text: Text, language: string): string {
    return pick(text, language);
}

/**
 * Human description of a raw B_STATE value such as "D4-4" or "PF-GLW2", or null if
 * the manual does not list it. The portal appends a suffix ("-4") that the manual
 * does not document; it is ignored here.
 */
export function describeState(raw: string | null | undefined, language: string): string | null {
    if (!raw) return null;
    const value = raw.trim().toUpperCase();
    if (STATE_CODES[value]) return pick(STATE_CODES[value], language);
    const powerFail = value.startsWith("PF-");
    const base = (powerFail ? value.slice(3) : value).split("-")[0];
    const text = STATE_CODES[base];
    if (!text) return null;
    return powerFail ? `${pick(text, language)} (${pick(POWER_FAIL_NOTE, language)})` : pick(text, language);
}

/** Description of a warning register such as "W11", or null if unknown. */
export function describeWarning(code: string, language: string): string | null {
    const text = WARNING_CODES[code.trim().toUpperCase()];
    return text ? pick(text, language) : null;
}
