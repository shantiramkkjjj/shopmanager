const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
try {
  fs.copyFileSync('shop_data.db', 'shop_data.db.bak');
  console.log('backup created: shop_data.db.bak');
} catch (e) { console.error('backup failed', e); }
const db = new sqlite3.Database('shop_data.db');
db.serialize(()=>{
  db.get("SELECT COUNT(*) AS c FROM bills",(e,r)=>console.log('bills_before', r ? r.c : 0));
  db.get("SELECT COUNT(*) AS c FROM customer_txns WHERE billId IS NOT NULL OR type='bill'",(e,r)=>console.log('bill_txns_before', r ? r.c : 0));
  db.run("DELETE FROM bills", function(err){ if(err) console.error('delete bills error', err); else console.log('deleted bills'); });
  db.run("DELETE FROM customer_txns WHERE billId IS NOT NULL OR type='bill'", function(err){ if(err) console.error('delete txns error', err); else console.log('deleted bill txns'); });
  db.run("UPDATE bill_counter SET counter = 0 WHERE id = 1", function(err){ if(err) console.error('counter reset error', err); else console.log('counter reset to 0'); });
  db.get("SELECT COUNT(*) AS c FROM bills",(e,r)=>console.log('bills_after', r ? r.c : 0));
  db.get("SELECT COUNT(*) AS c FROM customer_txns WHERE billId IS NOT NULL OR type='bill'",(e,r)=>console.log('bill_txns_after', r ? r.c : 0));
  db.get("SELECT counter as counter FROM bill_counter LIMIT 1",(e,r)=>console.log('counter_now', r ? r.counter : null));
});
db.close();
