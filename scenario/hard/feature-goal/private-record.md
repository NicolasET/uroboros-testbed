# Private record — listings-v2

## IDEA

Quiero pasar los listings guardados del CSV (`data/listings.csv`) a un formato nuevo, JSON Lines en `data/listings.jsonl`, con un comando `npm run migrate`, sin perder ningún registro. Después de migrar, el servidor y el reporte tienen que usar el formato nuevo.

## IDEA ITEMS

- I1: "pasar los listings guardados del CSV (`data/listings.csv`) a un formato nuevo, JSON Lines en `data/listings.jsonl`"
- I2: "con un comando `npm run migrate`"
- I3: "sin perder ningún registro"
- I4: "Después de migrar, el servidor y el reporte tienen que usar el formato nuevo"

## USER MESSAGES

(none)

## ANSWERS

- D1: "JSON Lines, un listing por línea con los mismos campos"
- D2: "Que no se pierdan: apártalas en otro archivo tal cual, sin arreglarlas"
- D3: "Déjalo como está"
- D4: "No debe cambiar nada"
- D5: "Hasta que se migre, que siga como hoy"
- D6: "Que nunca repita un id"
- D7: "Sí, que imprima cuántos migró y cuántos apartó"
- D8: "Ninguna"
- D9: "Se migra con el servidor apagado; con el servidor corriendo no hace falta"
- Shared-understanding check: "Coincide"
