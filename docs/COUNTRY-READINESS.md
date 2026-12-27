# Country readiness register

Review closed 27 December 2026. Scope is a release candidate on a private test installation. No external sign-off was supplied. Lebanon is the only market with application routes. Every other country is a non-transactional, public information preview. No customer, inventory, operational or legal approval is inherited.

**P** means a component or a reference was demonstrated and a launch condition is still unmet. **U** means unverified. Both block launch. The owner column assigns the work to a role and does not imply a staffed department. Every unresolved item must be reviewed before a pilot and at the latest on 26 March 2027. The technical checks expire on the next relevant code or data change. There are no approved commercial gates.

| Gate | LB | JO | SY | IQ | KW | SA | Owner and evidence still required in each jurisdiction |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 Supply | U | U | U | U | U | U | Marketplace · signed, current stock and price feed with availability audit |
| 2 Onboarding | P | U | U | U | U | U | Trust · verified entities, beneficial ownership where required, approval procedure, suspension drills |
| 3 Vehicles | P | U | U | U | U | U | Catalogue · licensed local fleet coverage and variant sampling, no extrapolation from photographs |
| 4 Fitment | P | U | U | U | U | U | Catalogue · reviewed documents, variant matching and dispute sampling |
| 5 Currencies | P | P | P | P | P | P | Finance · ISO data below, approve settlement, rounding, tax, invoices and any rate source |
| 6 Payments | P | U | U | U | U | U | Finance · COD settlement and reconciliation evidence or authorised adapter |
| 7 Logistics | P | U | U | U | U | U | Operations · tested areas, address validation, delivery terms, fee and SLA |
| 8 Returns | P | U | U | U | U | U | Consumer team · published policies, handling and evidence of refund settlement |
| 9 Insurance | P | U | U | U | U | U | Insurance · source review and eligibility for each distributed product |
| 10 Quotations | U | U | U | U | U | U | Insurance · authorisation, terms, live signed responses and integration test |
| 11 Service network | P | U | U | U | U | U | Partnerships · verified contact, control, availability and staffed response |
| 12 Roadside | U | U | U | U | U | U | Safety · verified operators, acceptance, location consent, escalation and drills |
| 13 Emergency | P | U | U | U | U | U | Safety · LB sources below, complete regional check, local sign-off and offline device drill |
| 14 Languages | P | P | P | P | P | P | Content · AR/EN preview, full LB application only, local dialect and legal-copy review |
| 15 Privacy and law | U | U | U | U | U | U | Counsel · signed country review including hosting, consumer, data and insurance law |
| 16 Support | P | U | U | U | U | U | Support · staffed channel, escalation, response times, accessible appeal and training |
| 17 Operations | P | U | U | U | U | U | SRE · named on-call, production alerts, restore rehearsal and incident ownership |
| 18 Acceptance | P | P | P | P | P | P | QA · automated preview checks, isolated LB/JO databases, full country journeys and device sign-off outstanding |

## Individual decisions

| Installation | Identity checked | Allowed scope and decision |
| --- | --- | --- |
| LB · 961 | LBP 2 · Asia/Beirut | Engineering demonstration in Arabic and English. USD cents for COD, whole LBP entry for personal expenses. No automatic conversion. No public pilot. |
| JO · 962 | JOD 3 · Asia/Amman | Preview and tested empty restricted database. A three-decimal settlement implementation and Jordan-specific contracts are missing. |
| SY · 963 | SYP 2 · Asia/Damascus | Preview only. Require current currency and payment review, local sourcing, legal and provider eligibility before any transactions. |
| IQ · 964 | IQD 3 · Asia/Baghdad | Preview only. Confirm local languages, supported regions, administrative boundaries and regional logistics. |
| KW · 965 | KWD 3 · Asia/Kuwait | Preview only. Require local vehicles, three-decimal amounts, delivery and consumer workflows. |
| SA · 966 | SAR 2 · Asia/Riyadh | Preview only. Require locally reviewed onboarding, tax, invoicing, data governance and insurance integrations. |

## Evidence register

All external reference checks below were made on 26 December 2026. Next review by 26 March 2027 or immediately following a change. No confidence is assigned to any unavailable data. Owner is accountable for rechecking each source. The dates in the country packs are exclusive at midnight UTC on the review date.

| Reference | Coverage and confidence | Responsible owner |
| --- | --- | --- |
| [ITU numbering plans](https://www.itu.int/oth/T0202.aspx?parent=T0202) | Official, high for listed dialling prefixes only | Market operations |
| [ISO 4217 register maintained by SIX](https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml) | Official, high for currency codes and minor-unit exponents. No rates or cash rounding inferred | Finance |
| [IANA country and time-zone mapping](https://data.iana.org/time-zones/tzdb/zone.tab) | High for listed identifiers. Update the runtime when zone rules change | Market operations |
| [Lebanese Red Cross](https://www.redcross.org.lb/get-in-touch/) | Official, high for 140 | Safety |
| [Civil Defense](https://civildefense.gov.lb/contact/) | Official, high for 125 | Safety |
| [Internal Security Forces](https://isf.gov.lb/contact-us/) | Official, high for 112 | Safety |
| [RTF published motor illustration](https://www.rtfinsurance.com/en/insurance/auto-insurance) | Medium for listed reference amounts only. Broker publication, no live quotation or partnership | Insurance operations |

Provider product links are recorded in [insurance-data.js](../apps/web/public/js/insurance-data.js). Treat ADIR, Cumberland, Fidelity, Libano-Suisse and MEDGULF as directory references pending renewed product-by-product review by insurance operations. No rating establishes ownership of a policy. Photographs have separate image credits. A matching model name does not establish availability, generation, exact engine or compatibility.

## Legal and emergency follow-up

Research attempts on 26 December 2026 are recorded below as leads. No enacted text, applicability analysis or professional legal opinion was established from these leads. Every entry has **unverified** legal confidence. Local counsel owns each review before a pilot, by 26 March 2027 at the latest.

| Market | Official lead and result |
| --- | --- |
| LB | [Ministry of Economy and Trade](https://www.economy.gov.lb/en/) reached. No determination on privacy, insurance sales, returns or distance selling. |
| JO | [Ministry of Digital Economy and Entrepreneurship](https://www.modee.gov.jo/EN/Pages/Personal_Data_Protection) could not be validated in this run. |
| SY | [Ministry of Communications](https://moct.gov.sy/) did not establish applicable rules. |
| IQ | [Ministry of Justice](https://www.moj.gov.iq/) timed out. |
| KW | [CITRA regulations](https://www.citra.gov.kw/sites/en/Pages/Regulations.aspx) index reached, specific regulation link unavailable. |
| SA | [SDAIA knowledge centre](https://dgp.sdaia.gov.sa/wps/portal/pdp/knowledgecenter/PDPL/PersonalDataProtectionLaw) reached. Current text, implementing decisions and applicability need independent review. |

Before release, obtain current law and a dated local decision on lawful bases, transfers, notices, cookies, children's data, retention, access and erasure, security incident reporting, guarantees, returns, tax, settlement and regulated intermediation. Verify emergency numbers with each authority separately. Lebanese 175 was withheld because the reference could not be rechecked. No guessed numbers are used for other markets.
