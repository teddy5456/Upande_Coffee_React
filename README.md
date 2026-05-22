# Kahawa Trail

Mobile companion for the Coffee Harvest module on Kaitet ERP. Tracks cherry from
the block, through pickup and weighbridge, drying tables, milling, and dispatch.

Built with Expo + React Native. Same UX language as Upande Harvest.

## Modules
- Harvest Log — daily bucket entries per harvester per block
- Harvest Pickup — tractor pickups, weighbridge, stock move to wet mill
- Daily Moisture — drying table moisture readings
- Drying Assignment — batch drying & yield
- Booking — outturn registration, transfer to dry mill
- Outturn Statement — milled output, grade breakdown
- Coffee Payment — pay harvesters by bucket
- Reports — block performance, cherry→clean, dispatch summary

## Backend
Talks to `coffee_harvest` Frappe app on the Kaitet bench via REST.
# Upande_Coffee_React
