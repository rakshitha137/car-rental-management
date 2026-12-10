const grid = document.querySelector('#car-grid');
let cars = [], currentFilter = 'All cars';
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const dateInput = (element, offset) => { const d = new Date(); d.setDate(d.getDate() + offset); element.min = d.toISOString().slice(0,10); element.value = element.min; };
dateInput(document.querySelector('#pickup'), 1); dateInput(document.querySelector('#return'), 4);
document.querySelector('#pickup').addEventListener('change', e => { const r=document.querySelector('#return'); r.min=e.target.value; if(r.value<=e.target.value){const d=new Date(e.target.value+'T00:00:00');d.setDate(d.getDate()+1);r.value=d.toISOString().slice(0,10);} });
async function loadCars(){
  try { const res=await fetch('/api/cars'); const body=await res.json(); if(!res.ok) throw new Error(body.error); cars=body.data; renderCars(); }
  catch(error){ grid.innerHTML=`<div class="empty">${esc(error.message || 'Could not load the fleet. Check your MongoDB connection.')}</div>`; }
}
function renderCars(){
  let list=cars.filter(c=>currentFilter==='All cars'||c.category===currentFilter);
  if(document.querySelector('#sort').value==='price') list.sort((a,b)=>a.pricePerDay-b.pricePerDay);
  if(!list.length){grid.innerHTML='<div class="empty">No cars in this category just yet. Try another filter.</div>';return;}
  grid.innerHTML=list.map(car=>`<article class="car-card"><div class="car-image"><img src="${esc(car.image)}" alt="${esc(car.name)}" loading="lazy"><span class="car-tag">${esc(car.category.toUpperCase())}</span><button class="heart" aria-label="Save ${esc(car.name)}">♡</button></div><div class="car-info"><div class="car-title"><div><h3>${esc(car.name)}</h3><p>${esc(car.make)}</p></div><div class="price">$${esc(car.pricePerDay)}<small> / day</small></div></div><div class="specs"><span>♙ ${esc(car.seats)} seats</span><span>⚙ ${esc(car.transmission)}</span><span>◉ ${esc(car.fuel)}</span></div><div class="card-bottom"><span>Free cancellation</span><button class="button dark book" data-car="${esc(car._id)}">Book this car <span>↗</span></button></div></div></article>`).join('');
}
document.querySelectorAll('.filter-tabs button').forEach(button=>button.addEventListener('click',()=>{document.querySelector('.filter-tabs .active').classList.remove('active');button.classList.add('active');currentFilter=button.dataset.filter;renderCars();}));
document.querySelector('#sort').addEventListener('change',renderCars);
grid.addEventListener('click',e=>{const button=e.target.closest('.book');if(!button)return;const car=cars.find(c=>c._id===button.dataset.car);if(!car)return;document.querySelector('#car-id').value=car._id;document.querySelector('#booking-car-name').textContent=car.name;document.querySelector('#booking-car-detail').textContent=`${car.category} · $${car.pricePerDay} per day · ${car.seats} seats`;const form=document.querySelector('#booking-form');form.elements.pickupDate.value=document.querySelector('#pickup').value;form.elements.returnDate.value=document.querySelector('#return').value;form.elements.pickupDate.min=document.querySelector('#pickup').min;form.elements.returnDate.min=form.elements.pickupDate.value;document.querySelector('#booking-error').textContent='';document.querySelector('#booking-dialog').showModal();});
document.querySelector('#search-form').addEventListener('submit',e=>{e.preventDefault();document.querySelector('#fleet').scrollIntoView({behavior:'smooth'});});
document.querySelector('#booking-form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget, error=document.querySelector('#booking-error'), data=Object.fromEntries(new FormData(form));data.carId=document.querySelector('#car-id').value;try{const res=await fetch('/api/bookings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const body=await res.json();if(!res.ok)throw new Error(body.error);document.querySelector('#booking-dialog').close();form.reset();const toast=document.querySelector('#toast');toast.textContent=`You're all set! Booking ${body.data._id.slice(-6).toUpperCase()} is confirmed.`;toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),5000);}catch(err){error.textContent=err.message||'Booking could not be completed.';}});
document.querySelector('.menu-toggle').addEventListener('click',()=>document.querySelector('#fleet').scrollIntoView({behavior:'smooth'}));
loadCars();
