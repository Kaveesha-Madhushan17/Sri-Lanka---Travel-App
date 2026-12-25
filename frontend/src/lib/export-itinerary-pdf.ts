// Dedicated Editorial A4 Travel Brochure PDF Exporter for Tour Sri itineraries.
// Instead of printing the raw web page, generates a luxury Ceylon Sanctuary travel booklet
// with cover banner, route ribbon, budget breakdown table, per-day cards (`break-inside: avoid`),
// stay summary, and Sri Lanka emergency contacts — ready to "Save as PDF"!

import type { TripPlanResponse } from "@/lib/api/client";
import { MONTHS } from "@/lib/constants";

function esc(value: string | number | null | undefined): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function exportItineraryBrochurePdf(
  plan: TripPlanResponse,
  options?: { sharedBy?: string },
): boolean {
  const win = window.open("", "_blank", "width=980,height=820");
  if (!win) return false;

  const monthName = MONTHS.find((m) => m.value === plan.month)?.name ?? `Month ${plan.month}`;
  const b = plan.budget_breakdown;

  const towns: string[] = [plan.start_city];
  for (const d of plan.itinerary) {
    if (d.base_town && d.base_town.toLowerCase() !== towns[towns.length - 1]?.toLowerCase()) {
      towns.push(d.base_town);
    }
  }

  const daysHtml = plan.itinerary
    .map((day) => {
      const activitiesHtml = day.activities
        .map(
          (act) => `
          <tr>
            <td class="time-col"><span class="pill">${esc(act.time_of_day)}</span></td>
            <td>
              <div class="act-name">${esc(act.place_name)}</div>
              <div class="act-desc">${esc(act.summary)}</div>
            </td>
            <td class="num-col">~${esc(act.duration_hours)}h</td>
            <td class="num-col">${act.entry_fee_usd > 0 ? `$${esc(act.entry_fee_usd)}` : "Free"}</td>
          </tr>`,
        )
        .join("");

      const stayBlock = day.stay
        ? `<div class="stay-box">
             <div class="box-kicker">TONIGHT'S STAY (${esc(day.stay.town.toUpperCase())})</div>
             <div class="stay-name">${esc(day.stay.name)}</div>
             <div class="stay-meta">${esc(day.stay.stay_type)} · Est. $${Math.round(day.stay.price_per_night_usd)}/night</div>
           </div>`
        : `<div class="stay-box stay-empty">
             <div class="box-kicker">FINAL DAY</div>
             <div class="stay-meta">Departure / return transfer — no overnight stay budgeted.</div>
           </div>`;

      return `
        <section class="day-card">
          <div class="day-header">
            <div>
              <div class="day-kicker">DAY ${String(day.day).padStart(2, "0")} · ${esc(day.region_name.toUpperCase())}</div>
              <h3 class="day-title">${esc(day.title)}</h3>
            </div>
            ${day.travel_note ? `<div class="travel-chip">${esc(day.travel_note)}</div>` : ""}
          </div>

          <table class="act-table">
            <thead>
              <tr>
                <th style="width:92px;">Time</th>
                <th>Activity &amp; Highlights</th>
                <th style="width:62px; text-align:right;">Dur.</th>
                <th style="width:72px; text-align:right;">Entry</th>
              </tr>
            </thead>
            <tbody>${activitiesHtml}</tbody>
          </table>

          <div class="day-footer">
            ${stayBlock}
            <div class="tips-box">
              <div><strong>Try eating:</strong> ${esc(day.food_suggestion)}</div>
              <div><strong>Local tip:</strong> ${esc(day.culture_tip)}</div>
              <div class="muted"><strong>Rainy backup:</strong> ${esc(day.rainy_day_backup)}</div>
            </div>
          </div>
        </section>`;
    })
    .join("");

  const alertsHtml = plan.weather_alerts
    .map((a) => `<li>${esc(a)}</li>`)
    .join("");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(plan.title)} — Tour Sri Travel Brochure</title>
<style>
  @page { size: A4; margin: 13mm 14mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #15221b;
    background: #ffffff;
    font-size: 10pt;
    line-height: 1.5;
  }
  .toolbar {
    position: sticky; top: 0; z-index: 10;
    display: flex; align-items: center; justify-content: space-between;
    background: #0d281c; color: #ffffff; padding: 10px 18px;
    font-size: 12px;
  }
  .toolbar button {
    background: #f59e0b; color: #142018; border: none; border-radius: 999px;
    padding: 7px 16px; font-weight: 700; cursor: pointer; font-size: 12px;
  }
  .sheet { max-width: 820px; margin: 0 auto; padding: 18px 20px 30px; }
  @media print {
    .toolbar { display: none !important; }
    .sheet { max-width: 100%; padding: 0; }
  }

  /* Cover Masthead */
  .cover {
    background: linear-gradient(135deg, #0b2419 0%, #14533c 62%, #0e3223 100%);
    color: #ffffff;
    border-radius: 16px;
    padding: 24px 26px;
    margin-bottom: 16px;
    position: relative;
    overflow: hidden;
  }
  .cover-eyebrow {
    font-size: 9pt; letter-spacing: 2px; text-transform: uppercase;
    color: #fcd34d; font-weight: 700; margin-bottom: 6px;
  }
  .cover h1 {
    font-family: Georgia, "Times New Roman", serif;
    font-size: 24pt; line-height: 1.12; margin: 0 0 8px 0; font-weight: 700;
  }
  .cover p { margin: 0 0 14px 0; color: rgba(236, 253, 245, 0.88); font-size: 9.8pt; }
  .cover-chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .cover-chip {
    background: rgba(255,255,255,0.13); border: 1px solid rgba(255,255,255,0.22);
    border-radius: 999px; padding: 4px 11px; font-size: 8.5pt; font-weight: 600;
  }
  .cover-chip.gold { background: rgba(251,191,36,0.22); border-color: rgba(251,191,36,0.5); color: #fde68a; }

  /* Route Ribbon */
  .route-ribbon {
    background: #faf8f3; border: 1px solid #e2ddd2; border-left: 4px solid #c88a2e;
    border-radius: 10px; padding: 10px 14px; margin-bottom: 16px; font-size: 9.2pt;
  }
  .route-ribbon strong { color: #14533c; }

  /* Executive Grid */
  .summary-grid { display: grid; grid-template-columns: 1.15fr 1fr; gap: 12px; margin-bottom: 18px; }
  .panel {
    border: 1px solid #dfe6e1; border-radius: 12px; padding: 14px;
    background: #fcfdfb; break-inside: avoid;
  }
  .panel h2 {
    font-family: Georgia, serif; font-size: 12pt; color: #14533c;
    margin: 0 0 10px 0; padding-bottom: 6px; border-bottom: 1px solid #e7ece9;
  }
  .budget-total {
    display: flex; justify-content: space-between; align-items: baseline;
    margin-bottom: 10px;
  }
  .budget-usd { font-size: 18pt; font-weight: 800; color: #14533c; }
  .budget-lkr { font-size: 8.5pt; color: #55665c; }
  .budget-rows { width: 100%; border-collapse: collapse; font-size: 9pt; }
  .budget-rows td { padding: 4px 0; border-bottom: 1px dashed #e5ebe7; }
  .budget-rows td:last-child { text-align: right; font-weight: 700; }
  .weather-list { margin: 8px 0 0 0; padding-left: 16px; font-size: 8.8pt; color: #36473d; }
  .weather-list li { margin-bottom: 4px; }

  /* Day Cards */
  .section-heading {
    font-family: Georgia, serif; font-size: 15pt; color: #14533c;
    margin: 18px 0 10px 0; border-bottom: 2px solid #14533c; padding-bottom: 4px;
  }
  .day-card {
    border: 1px solid #d9e2dc; border-radius: 12px; overflow: hidden;
    margin-bottom: 14px; break-inside: avoid; page-break-inside: avoid;
  }
  .day-header {
    background: #eef5f0; border-bottom: 1px solid #d9e2dc;
    padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; gap: 10px;
  }
  .day-kicker { font-size: 8pt; font-weight: 800; letter-spacing: 1.4px; color: #14533c; }
  .day-title { font-family: Georgia, serif; font-size: 12.5pt; margin: 2px 0 0 0; color: #15221b; }
  .travel-chip {
    background: #ffffff; border: 1px solid #cfdcd4; border-radius: 8px;
    padding: 4px 8px; font-size: 8pt; color: #3b4f44; max-width: 260px;
  }
  .act-table { width: 100%; border-collapse: collapse; font-size: 9pt; }
  .act-table th {
    text-align: left; font-size: 7.8pt; text-transform: uppercase; letter-spacing: 0.8px;
    color: #55665c; background: #f8faf8; padding: 6px 12px; border-bottom: 1px solid #e6ece8;
  }
  .act-table td { padding: 7px 12px; border-bottom: 1px solid #eef2ef; vertical-align: top; }
  .pill {
    display: inline-block; background: #e6f0ea; color: #14533c;
    border-radius: 999px; padding: 2px 8px; font-size: 7.8pt; font-weight: 700;
  }
  .act-name { font-weight: 700; color: #15221b; }
  .act-desc { font-size: 8.5pt; color: #4f6157; margin-top: 2px; }
  .num-col { text-align: right; white-space: nowrap; font-weight: 600; color: #35473d; }

  .day-footer {
    display: grid; grid-template-columns: 1fr 1.5fr; gap: 10px;
    padding: 10px 12px; background: #faf8f3; font-size: 8.5pt;
  }
  .stay-box {
    background: #ffffff; border: 1px solid #d5e3da; border-left: 3px solid #14533c;
    border-radius: 8px; padding: 8px 10px;
  }
  .stay-empty { border-left-color: #c88a2e; }
  .box-kicker { font-size: 7.2pt; font-weight: 800; letter-spacing: 1px; color: #14533c; }
  .stay-name { font-weight: 700; font-size: 9.5pt; margin-top: 2px; }
  .stay-meta { color: #55665c; font-size: 8.2pt; text-transform: capitalize; }
  .tips-box { display: flex; flex-direction: column; gap: 3px; }
  .muted { color: #55665c; }

  /* Emergency Footer */
  .essentials-bar {
    margin-top: 16px; border-radius: 12px; background: #0f291c; color: #ecfdf5;
    padding: 12px 16px; font-size: 8.5pt; break-inside: avoid;
    display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px;
  }
  .essentials-bar strong { color: #fcd34d; }
</style>
</head>
<body>
  <div class="toolbar">
    <span>Tour Sri · Editorial A4 Travel Brochure Preview</span>
    <button onclick="window.print()">Save as PDF / Print</button>
  </div>

  <div class="sheet">
    <header class="cover">
      <div class="cover-eyebrow">
        TOUR SRI · ශ්‍රී ලංකාව · PERSONALIZED TRAVEL BROCHURE${options?.sharedBy ? ` · SHARED BY ${esc(options.sharedBy.toUpperCase())}` : ""}
      </div>
      <h1>${esc(plan.title)}</h1>
      <p>${esc(plan.summary)}</p>
      <div class="cover-chips">
        <span class="cover-chip">${esc(plan.days)} Days</span>
        <span class="cover-chip">${esc(monthName)} · From ${esc(plan.start_city)}</span>
        <span class="cover-chip">${esc(plan.budget.toUpperCase())} Tier</span>
        <span class="cover-chip gold">Est. $${Math.round(b.total_usd).toLocaleString()} USD (≈ LKR ${b.total_lkr.toLocaleString()})</span>
      </div>
    </header>

    <div class="route-ribbon">
      <strong>Island Route:</strong> ${esc(towns.join("  →  "))}
    </div>

    <div class="summary-grid">
      <div class="panel">
        <h2>Budget Breakdown (1 Traveller)</h2>
        <div class="budget-total">
          <span class="budget-usd">$${Math.round(b.total_usd).toLocaleString()} USD</span>
          <span class="budget-lkr">≈ LKR ${b.total_lkr.toLocaleString()}</span>
        </div>
        <table class="budget-rows">
          <tr><td>Accommodations (${esc(b.nights)} nights)</td><td>$${Math.round(b.accommodation_usd)}</td></tr>
          <tr><td>Entry Fees (DB Verified)</td><td>$${Math.round(b.entry_fees_usd)}</td></tr>
          <tr><td>Intercity Transport</td><td>$${Math.round(b.transport_usd)}</td></tr>
          <tr><td>Meals &amp; Local Tuk-Tuks</td><td>$${Math.round(b.meals_and_misc_usd)}</td></tr>
        </table>
      </div>

      <div class="panel">
        <h2>Season &amp; Weather Advisory</h2>
        <div style="font-size:8.8pt; color:#2b3d33;">${esc(plan.season_summary)}</div>
        <ul class="weather-list">${alertsHtml}</ul>
      </div>
    </div>

    <h2 class="section-heading">Day-by-Day Travel Schedule</h2>
    ${daysHtml}

    <footer class="essentials-bar">
      <div><strong>Emergency Sri Lanka:</strong> Police 119 · Ambulance (Suwa Seriya) 1990 · Tourist Police 1912</div>
      <div><strong>Temple Tip:</strong> Cover shoulders &amp; knees; remove shoes &amp; hats.</div>
    </footer>
  </div>

  <script>
    window.addEventListener("load", function () {
      setTimeout(function () { window.print(); }, 250);
    });
  </script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
