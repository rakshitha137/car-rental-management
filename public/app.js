const grid = document.querySelector('#car-grid');
let cars = [], currentFilter = 'All cars';
let currentUser = null;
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
grid.addEventListener('click',e=>{const button=e.target.closest('.book');if(!button)return;if(!currentUser){setAuthMode('login');document.querySelector('#auth-dialog').showModal();showToast('Sign in to book your car.');return;}const car=cars.find(c=>c._id===button.dataset.car);if(!car)return;document.querySelector('#car-id').value=car._id;document.querySelector('#booking-car-name').textContent=car.name;document.querySelector('#booking-car-detail').textContent=`${car.category} · $${car.pricePerDay} per day · ${car.seats} seats`;const form=document.querySelector('#booking-form');form.elements.pickupDate.value=document.querySelector('#pickup').value;form.elements.returnDate.value=document.querySelector('#return').value;form.elements.pickupDate.min=document.querySelector('#pickup').min;form.elements.returnDate.min=form.elements.pickupDate.value;form.elements.customerName.value=currentUser.name;form.elements.email.value=currentUser.email;document.querySelector('#booking-error').textContent='';document.querySelector('#booking-dialog').showModal();});
document.querySelector('#search-form').addEventListener('submit',e=>{e.preventDefault();document.querySelector('#fleet').scrollIntoView({behavior:'smooth'});});
document.querySelector('#booking-form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget, error=document.querySelector('#booking-error'), data=Object.fromEntries(new FormData(form));data.carId=document.querySelector('#car-id').value;try{const res=await fetch('/api/bookings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const body=await res.json();if(!res.ok)throw new Error(body.error);document.querySelector('#booking-dialog').close();form.reset();const toast=document.querySelector('#toast');toast.textContent=`You're all set! Booking ${body.data._id.slice(-6).toUpperCase()} is confirmed.`;toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),5000);}catch(err){error.textContent=err.message||'Booking could not be completed.';}});
document.querySelector('.menu-toggle').addEventListener('click',()=>document.querySelector('#fleet').scrollIntoView({behavior:'smooth'}));

function showToast(message){const toast=document.querySelector('#toast');toast.textContent=message;toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),4500);}
function renderAccount(){
  const signedIn=Boolean(currentUser);
  document.querySelector('#auth-open').hidden=signedIn;
  document.querySelector('#account-panel').hidden=!signedIn;
  document.querySelector('#account-name').textContent=signedIn?`${currentUser.name}${currentUser.role==='admin'?' · Admin':''}`:'';
  document.querySelector('#bookings-open').textContent=currentUser?.role==='admin'?'Manage bookings':'My bookings';
  document.querySelector('#add-car-open').hidden=currentUser?.role!=='admin';
}
async function loadAccount(){
  try{const res=await fetch('/api/auth/me');if(res.ok){const body=await res.json();currentUser=body.data;}}catch{}
  renderAccount();
}
function setAuthMode(mode){
  const registering=mode==='register';
  document.querySelectorAll('[data-auth-mode]').forEach(button=>button.classList.toggle('active',button.dataset.authMode===mode));
  document.querySelector('#auth-name-field').hidden=!registering;
  const form=document.querySelector('#auth-form');
  form.elements.name.required=registering;
  form.elements.password.autocomplete=registering?'new-password':'current-password';
  document.querySelector('#auth-title').textContent=registering?'Make yourself at home.':'Welcome back.';
  document.querySelector('#auth-subtitle').textContent=registering?'Create an account and keep your next trip close.':'Sign in to your Roam account.';
  document.querySelector('#auth-submit').innerHTML=`${registering?'Create account':'Log in'} <span>↗</span>`;
  document.querySelector('#auth-error').textContent='';
  form.dataset.mode=mode;
}
document.querySelector('#auth-open').addEventListener('click',()=>{setAuthMode('login');document.querySelector('#auth-dialog').showModal();});
document.querySelectorAll('[data-auth-mode]').forEach(button=>button.addEventListener('click',()=>setAuthMode(button.dataset.authMode)));
document.querySelector('#auth-form').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget,mode=form.dataset.mode,error=document.querySelector('#auth-error');
  const data=Object.fromEntries(new FormData(form));
  try{const response=await fetch(`/api/auth/${mode==='register'?'register':'login'}`,{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify(data)});const body=await response.json();if(!response.ok)throw new Error(body.error);currentUser=body.data;renderAccount();document.querySelector('#auth-dialog').close();form.reset();showToast(`Welcome${mode==='register'?' to Roam':''}, ${currentUser.name.split(' ')[0]}.`);}
  catch(err){error.textContent=err.message||'Could not sign in. Please try again.';}
});
document.querySelector('#sign-out').addEventListener('click',async()=>{await fetch('/api/auth/logout',{method:'POST',credentials:'same-origin'});currentUser=null;renderAccount();showToast('You’re signed out.');});
function formatBookingDate(value){const date=new Date(value);return Number.isNaN(date.getTime())?'—':new Intl.DateTimeFormat(undefined,{year:'numeric',month:'short',day:'numeric'}).format(date);}
function renderBookings(bookings){
  const list=document.querySelector('#bookings-list');
  if(!bookings.length){list.innerHTML='<div class="booking-empty">No bookings yet.</div>';return;}
  list.innerHTML=bookings.map(booking=>{
    const cancelled=booking.status==='cancelled';
    const carName=booking.car?.name||'Car details unavailable';
    const reference=String(booking._id||'').slice(-6).toUpperCase();
    return `<article class="booking-card"><div class="booking-card-head"><div><span class="booking-reference">BOOKING ${esc(reference)}</span><h3>${esc(carName)}</h3></div><span class="booking-status ${cancelled?'cancelled':'confirmed'}">${esc(booking.status)}</span></div><div class="booking-details"><p><b>Customer</b><span>${esc(booking.customerName)}</span></p><p><b>Email</b><span>${esc(booking.email)}</span></p><p><b>Pick-up</b><span>${esc(formatBookingDate(booking.pickupDate))}</span></p><p><b>Return</b><span>${esc(formatBookingDate(booking.returnDate))}</span></p><p><b>Total</b><span>$${esc(booking.totalPrice)}</span></p></div>${cancelled?'':'<button class="booking-cancel" data-cancel-booking="'+esc(booking._id)+'">Cancel booking</button>'}</article>`;
  }).join('');
}
async function loadBookings(){
  const list=document.querySelector('#bookings-list'), error=document.querySelector('#bookings-error');
  error.textContent='';list.innerHTML='<p class="muted">Loading bookings…</p>';
  try{const response=await fetch('/api/bookings',{credentials:'same-origin'});const body=await response.json();if(!response.ok)throw new Error(body.error);renderBookings(body.data||[]);}
  catch(err){list.innerHTML='';error.textContent=err.message||'Could not load bookings.';}
}
document.querySelector('#bookings-open').addEventListener('click',async()=>{
  const isAdmin=currentUser?.role==='admin';
  document.querySelector('#bookings-title').textContent=isAdmin?'All bookings.':'My bookings.';
  document.querySelector('#bookings-subtitle').textContent=isAdmin?'Review customer, vehicle, dates, status, and total for every booking.':'Review your reservations and cancel a confirmed booking.';
  document.querySelector('#bookings-dialog').showModal();
  await loadBookings();
});
document.querySelector('#bookings-list').addEventListener('click',async event=>{
  const button=event.target.closest('[data-cancel-booking]');if(!button)return;
  button.disabled=true;
  try{
    const response=await fetch(`/api/bookings/${encodeURIComponent(button.dataset.cancelBooking)}`,{method:'PATCH',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({status:'cancelled'})});
    const body=await response.json();if(!response.ok)throw new Error(body.error);
    await loadBookings();showToast('Booking cancelled.');
  }catch(err){button.disabled=false;document.querySelector('#bookings-error').textContent=err.message||'Could not cancel this booking.';}
});
document.querySelector('#add-car-open').addEventListener('click',()=>{document.querySelector('#car-error').textContent='';document.querySelector('#car-dialog').showModal();});
document.querySelector('#car-form').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget,error=document.querySelector('#car-error'),data=Object.fromEntries(new FormData(form));
  data.pricePerDay=Number(data.pricePerDay);data.seats=Number(data.seats);data.featured=form.elements.featured.checked;
  try{const response=await fetch('/api/cars',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify(data)});const body=await response.json();if(!response.ok)throw new Error(body.error);document.querySelector('#car-dialog').close();form.reset();await loadCars();showToast(`${body.data.name} was added to the fleet.`);}
  catch(err){error.textContent=err.message||'Could not add this car. Please try again.';}
});
loadAccount();
loadCars();
