# Service card photo sources

Real stock photographs only (no AI images, no illustrations). Unsplash License and Pexels License both allow free commercial use without attribution; credits are recorded here anyway.
When replacing a photo, save it under a **new file name** (and update `src/config/office-services.ts`) — optimized images are cached for 30 days (`next.config.ts` `minimumCacheTTL`), so a file overwritten under the same name keeps showing the old photo.
Normalized with macOS `sips` (long edge 1200px, JPEG). Portrait originals for snack-box, pantry-supplies and hvac-inspection were center-cropped to 4:3 landscape.

key | photographer | source page URL | license | download date
--- | --- | --- | --- | ---
office-cleaning | Tima Miroshnichenko | https://www.pexels.com/photo/group-of-people-cleaning-a-dining-room-6197108/ | Pexels License | 2026-09-16
restroom-cleaning | Matilda Wormwood | https://www.pexels.com/photo/person-in-latex-gloves-cleaning-washbasin-4098885/ | Pexels License | 2026-09-16
water-purifier | RDNE Stock project | https://www.pexels.com/photo/person-pouring-water-on-white-cup-7845036/ | Pexels License | 2026-09-16
ice-maker | cottonbro studio | https://www.pexels.com/photo/person-holding-clear-glass-mug-4667190/ | Pexels License | 2026-09-16
aircon-cleaning | José Andrés Pacheco Cortes | https://www.pexels.com/photo/man-drilling-an-aircon-casing-5463581/ | Pexels License | 2026-09-16
snack-box | Vu Nghi Thai | https://unsplash.com/photos/a-wooden-table-topped-with-bowls-of-food-YHnffxDCYZg | Unsplash License | 2026-09-16
pantry-supplies | Dũng Phạm | https://www.pexels.com/photo/paper-cups-and-bowls-with-forks-and-straws-on-table-25551694/ | Pexels License | 2026-09-16
pest-control | Michelangelo Buonarroti | https://www.pexels.com/photo/a-person-in-a-protective-suit-fumigating-a-table-4176417/ | Pexels License | 2026-09-16
entrance-mat | K Adams | https://unsplash.com/photos/a-black-door-mat-sitting-on-the-side-of-a-door-bahNs99wYng | Unsplash License | 2026-09-16
water-tank-cleaning | CX LEE | https://www.pexels.com/photo/urban-rooftop-water-tank-against-blue-sky-36424092/ | Pexels License | 2026-09-16
bidet | John Cameron | https://unsplash.com/photos/close-up-of-a-modern-toilet-control-panel-with-buttons-xaz9IPZQ86o | Unsplash License | 2026-09-16
copier | Mikhail Nilov | https://www.pexels.com/photo/person-using-a-photocopier-9301887/ | Pexels License | 2026-09-16
coffee-machine | Jakub Żerdzicki | https://unsplash.com/photos/espresso-machine-with-cups-and-laptop-on-counter-HbI-pbY7g4w | Unsplash License | 2026-09-16
bottled-water | Thilina Alagiyawanna | https://www.pexels.com/photo/blue-water-bottles-pattern-in-bright-sunlight-37933300/ | Pexels License | 2026-09-16
document-shredding | Mahen Rin | https://unsplash.com/photos/a-pile-of-white-shredded-paper-sitting-on-top-of-a-table-DQHT-HrfiiQ | Unsplash License | 2026-09-16
plant-care | cottonbro studio | https://www.pexels.com/photo/a-person-watering-plant-9710642/ | Pexels License | 2026-09-16
uniform-laundry | Ryoji Hayasaka | https://unsplash.com/photos/white-dress-shirt-hangign-on-clothes-gkbAYJIMVDA | Unsplash License | 2026-09-16
hvac-inspection | José Andrés Pacheco Cortes | https://www.pexels.com/photo/man-repairing-cables-in-a-car-6471913/ | Pexels License | 2026-09-16
fire-safety | Mark John Hilario | https://www.pexels.com/photo/red-fire-extinguisher-on-white-wall-12939477/ | Pexels License | 2026-09-16


## Edits — brand marks removed (2026-12-22)

Owner request 2026-12-22: no brand marks or product lettering on service photos. Both licenses allow modification.
Same-subject photos on Pexels and Unsplash were checked first; the candidates also showed maker labels or did not fit the cards, so these three keep the same photo with only the brand/lettering areas blurred.
Done by a script (crop → 1200×900 → Gaussian blur on the listed boxes, soft edges); coordinates are in the 1200×900 output.

key | source used (downloaded 2026-12-22) | crop to 4:3 | blurred areas
--- | --- | --- | ---
fire-safety | same Pexels photo (12939477), 2400px download | x 264–2400 of 2400×1602 | extinguisher label with maker logo and product text (803,508–892,622); inspection tag lettering (824,404–872,444); small lettering on the strap band (790,470–900,492)
aircon-cleaning | same Pexels photo (5463581), 2400px download | y 55–1855 of 2400×1910 | shop sign logo in the background (895,128–985,198); company lettering on the worker's shirt (248,368–428,474); warning sticker on the unit (934,246–1036,312); rating plate with certification marks (1074,284–1136,444); small stickers inside the electrical box (660,400–776,434)
bidet | previous file (Unsplash xaz9IPZQ86o, already 1200×900) | none | maker mark at the right end of the control panel (936,254–1004,292)

Skipped: air-purifier (no free photo of an air purifier in an office/meeting room; candidates were home interiors, dim, or mislabeled napkin dispensers).
