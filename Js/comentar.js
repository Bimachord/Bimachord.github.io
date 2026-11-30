// ///////////////////////////////////////////////////////////////////////////
// FIREBASE CONFIGURATION DAN INITIALIZATION (LOGIC TIDAK BERUBAH)
// ///////////////////////////////////////////////////////////////////////////
var firebaseConfig = {
   apiKey: "AIzaSyCxgwhRJeRailX_oDGp6XrqIAsD6wVilU8",
   authDomain: "userbc-d8204.firebaseapp.com",
   projectId: "userbc-d8204",
   storageBucket: "userbc-d8204.appspot.com",
   messagingSenderId: "941116930960",
   appId: "1:941116930960:web:71d002aabbbedf45a21115",
   measurementId: "G-JQ0SDKH6MT"
};
firebase.initializeApp(firebaseConfig);
var database = firebase.database();
var commentsRef = database.ref('comments');

// ///////////////////////////////////////////////////////////////////////////
// GLOBAL STATE UNTUK PAGINATION BALASAN (LOGIC TIDAK BERUBAH)
// ///////////////////////////////////////////////////////////////////////////
// Menyimpan jumlah balasan yang sudah ditampilkan per ID komentar.
window.replyPageCounters = {};
// Jumlah balasan yang ditampilkan per klik.
window.replyDisplayLimit = 3;


// ///////////////////////////////////////////////////////////////////////////
// UTILITY FUNCTION (LOGIC TIDAK BERUBAH)
// ///////////////////////////////////////////////////////////////////////////

// Utility: buat elemen aman dari XSS (Hanya untuk teks biasa, bukan untuk HTML)
function createSafeElement(tag, className, text) {
   const el = document.createElement(tag);
   if (className) el.className = className;
   if (text !== undefined) el.textContent = text;
   return el;
}

// ///////////////////////////////////////////////////////////////////////////
// NOTIFIKASI BALASAN KOMENTAR (in-app + browser notification saat tab aktif)
// ///////////////////////////////////////////////////////////////////////////
function emailNotificationKey(email) {
  return (email || '').toLowerCase().replace(/[.$#[\]/]/g, '_');
}

function requestCommentNotificationPermission() {
  if (!('Notification' in window)) {
    alert('Browser ini belum mendukung notifikasi.');
    return;
  }
  Notification.requestPermission().then(permission => {
    if (permission === 'granted') showCommentToast('Notifikasi balasan diaktifkan.');
    else showCommentToast('Notifikasi tidak diizinkan.');
  });
}

function showCommentToast(message) {
  let toast = document.getElementById('comment-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'comment-toast';
    toast.className = 'fixed bottom-24 right-4 z-[60] max-w-xs px-4 py-3 rounded-xl bg-gray-900 text-white text-sm shadow-2xl ring-1 ring-green-400/30 hidden';
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.remove('hidden');
  setTimeout(() => toast.classList.add('hidden'), 4000);
}

function showBrowserNotification(data) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const n = new Notification('Balasan komentar Bimachord', {
    body: `${data.from || 'Seseorang'} membalas komentar Anda: ${data.text || ''}`,
    icon: '/icon/android-icon-192x192.png',
    tag: 'bimachord-reply-' + (data.replyId || Date.now())
  });
  n.onclick = () => { window.focus(); n.close(); };
}

function initReplyNotifications() {
  firebase.auth().onAuthStateChanged(user => {
    const badge = document.getElementById('notification-badge');
    if (!user || !badge) return;
    const key = emailNotificationKey(user.email);
    const inboxRef = database.ref(`notificationInbox/${key}`);
    let initialized = false;

    inboxRef.on('child_added', snap => {
      const data = snap.val() || {};
      if (!initialized) { initialized = true; return; }
      if (data.read) return;
      showBrowserNotification(data);
      showCommentToast(`${data.from || 'Seseorang'} membalas komentar Anda`);
      inboxRef.child(snap.key).update({ read: true });
      badge.classList.remove('hidden');
    });

    inboxRef.on('value', snap => {
      let unread = 0;
      snap.forEach(child => { if (!(child.val() || {}).read) unread++; });
      badge.classList.toggle('hidden', unread === 0);
    });
  });
}
// ///////////////////////////////////////////////////////////////////////////
// MAIN LOGIC FUNCTIONS (LOGIC TIDAK BERUBAH)
// ///////////////////////////////////////////////////////////////////////////

// Submit komentar
document.getElementById('comment-form').addEventListener('submit', function(event) {
   event.preventDefault();
   var comment = document.getElementById('comment').value.trim();

   if (!comment) {
     alert("Komentar tidak boleh kosong.");
     return;
   }

   var user = firebase.auth().currentUser;
   if (user) {
     var submitBtn = document.querySelector('#comment-form button[type="submit"]');
     var originalText = submitBtn ? submitBtn.textContent : '';
     if (submitBtn) {
       submitBtn.disabled = true;
       submitBtn.textContent = 'Mengirim...';
     }

     var newCommentRef = commentsRef.push();
     newCommentRef.set({
        username: user.email,
        comment: comment,
        timestamp: new Date().toISOString(),
        likes: 0,
        usersLiked: {},
        replies: {}
     }).then(() => {
       document.getElementById('comment').value = '';
       if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = originalText; }
       fetchComments();
     }).catch((error) => {
       console.error('Error writing new message to Firebase Database', error);
       if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = originalText; }
     });
   } else {
     window.location.href = 'login.html';
   }
});

// Handle like
function handleLike(commentId, isReply, parentId = null) {
   const user = firebase.auth().currentUser;
   if (user) {
     const commentRef = isReply
       ? commentsRef.child(parentId).child('replies').child(commentId)
       : commentsRef.child(commentId);

     commentRef.once('value', (snapshot) => {
       const data = snapshot.val();
       const updates = {};

       if (!data.usersLiked || !data.usersLiked[user.uid]) {
         updates['/likes'] = (data.likes || 0) + 1;
         updates[`/usersLiked/${user.uid}`] = true;
       } else {
         updates['/likes'] = (data.likes || 0) - 1;
         updates[`/usersLiked/${user.uid}`] = null;
       }

       commentRef.update(updates);
     });
   } else {
     window.location.href = 'login.html';
   }
}

// Toggle balasan
function toggleReplies(commentId) {
   const repliesContainer = document.getElementById(`replies-container-${commentId}`);
   const replyForm = document.getElementById(`reply-form-${commentId}`);
   
   repliesContainer.classList.toggle('hidden');
   replyForm.classList.toggle('hidden');
   
   // Reset counter saat membuka/menutup
   if (!repliesContainer.classList.contains('hidden')) {
       window.replyPageCounters[commentId] = window.replyDisplayLimit;
   } else {
       delete window.replyPageCounters[commentId];
   }

   fetchReplies(commentId);
}

// Submit balasan
function submitReply(event, commentId) {
   event.preventDefault();
   const reply = document.getElementById(`reply-input-${commentId}`).value.trim();
   const user = firebase.auth().currentUser;

   if (!reply) {
     alert("Balasan tidak boleh kosong.");
     return;
   }

   if (user) {
     const replyData = {
       username: user.email,
       comment: reply,
       timestamp: new Date().toISOString(),
       likes: 0,
       usersLiked: {}
     };

     const repliesRef = commentsRef.child(commentId).child('replies').push();
     repliesRef.set(replyData).then(() => {
       document.getElementById(`reply-input-${commentId}`).value = '';

       // Notifikasi balasan untuk penulis komentar utama
       commentsRef.child(commentId).once('value').then((parentSnap) => {
         const parent = parentSnap.val() || {};
         const recipientEmail = (parent.username || '').toLowerCase();
         const senderEmail = (user.email || '').toLowerCase();
         if (recipientEmail && recipientEmail !== senderEmail) {
           const recipientKey = recipientEmail.replace(/[.$#[\]/]/g, '_');
           database.ref(`notificationInbox/${recipientKey}`).push({
             type: 'reply',
             from: user.email,
             text: reply,
             commentId: commentId,
             replyId: repliesRef.key,
             timestamp: new Date().toISOString(),
             read: false
           });
         }
       });
       
       // Tingkatkan counter agar balasan baru otomatis tampil (jika kita ingin balasan baru tetap muncul di akhir)
       window.replyPageCounters[commentId] = (window.replyPageCounters[commentId] || window.replyDisplayLimit) + 1;

       fetchReplies(commentId);
       fetchComments(); 
     });
   } else {
     window.location.href = 'login.html';
   }
}

// Load 3 balasan berikutnya
function loadMoreReplies(commentId) {
    window.replyPageCounters[commentId] += window.replyDisplayLimit;
    fetchReplies(commentId, true);
}


// ///////////////////////////////////////////////////////////////////////////
// RENDERING AND DISPLAY
// ///////////////////////////////////////////////////////////////////////////

// Ambil balasan (PAGINATION + TAMPILAN FB-LIKE)
function fetchReplies(commentId, isLoadMore = false) {
    const repliesContainer = document.getElementById(`replies-container-${commentId}`);
    if (!repliesContainer) return;

    if (!window.replyPageCounters[commentId] && !isLoadMore) window.replyPageCounters[commentId] = window.replyDisplayLimit;
    const currentLimit = window.replyPageCounters[commentId];

    commentsRef.child(commentId).child('replies').on('value', (snapshot) => {
        repliesContainer.innerHTML = '';

        const allReplies = [];
        snapshot.forEach(childSnapshot => allReplies.push({ key: childSnapshot.key, ...childSnapshot.val() }));
        allReplies.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

        const totalReplies = allReplies.length;
        const startIndex = Math.max(0, totalReplies - currentLimit);
        const repliesToDisplay = allReplies.slice(startIndex, totalReplies);
        const currentUser = firebase.auth().currentUser;

        repliesToDisplay.forEach(reply => {
            const liked = currentUser && reply.usersLiked && reply.usersLiked[currentUser.uid];
            const row = createSafeElement('div', 'flex items-start gap-2.5 mb-3');

            const avatar = createSafeElement('div', 'w-8 h-8 rounded-full bg-gradient-to-br from-green-500/30 to-green-700/20 ring-1 ring-green-400/30 flex items-center justify-center text-green-300 text-xs font-bold shrink-0');
            avatar.textContent = (reply.username || '?').charAt(0).toUpperCase();
            row.appendChild(avatar);

            const bubbleWrap = createSafeElement('div', 'flex-grow min-w-0');
            const bubble = createSafeElement('div', 'bg-gray-700/70 rounded-2xl rounded-tl-sm px-3 py-2 ring-1 ring-white/5');
            bubble.appendChild(createSafeElement('p', 'text-green-300 text-xs font-semibold mb-1 break-words', reply.username));
            bubble.appendChild(createSafeElement('p', 'text-gray-100 text-sm leading-relaxed break-words', reply.comment));

            const meta = createSafeElement('div', 'flex items-center gap-3 mt-1.5');
            meta.appendChild(createSafeElement('span', 'text-gray-500 text-[11px]', new Date(reply.timestamp).toLocaleString()));

            const likeBtn = document.createElement('button');
            likeBtn.className = `text-[11px] font-semibold flex items-center gap-1 ${liked ? 'text-green-400' : 'text-gray-400 hover:text-green-300'}`;
            likeBtn.innerHTML = `<i class="${liked ? 'fas' : 'far'} fa-thumbs-up"></i>`;
            likeBtn.appendChild(document.createTextNode(` ${reply.likes || 0}`));
            likeBtn.onclick = () => handleLike(reply.key, true, commentId);
            meta.appendChild(likeBtn);

            const replyBtn = document.createElement('button');
            replyBtn.className = 'text-[11px] font-semibold text-gray-400 hover:text-green-300';
            replyBtn.textContent = 'Balas';
            replyBtn.onclick = () => {
                document.getElementById(`replies-container-${commentId}`).classList.add('hidden');
                document.getElementById(`reply-form-${commentId}`).classList.remove('hidden');
                document.getElementById(`reply-input-${commentId}`).focus();
            };
            meta.appendChild(replyBtn);

            bubble.appendChild(meta);
            bubbleWrap.appendChild(bubble);
            row.appendChild(bubbleWrap);
            repliesContainer.appendChild(row);
        });

        if (totalReplies > currentLimit) {
            const remaining = totalReplies - currentLimit;
            const loadMoreBtn = document.createElement('button');
            loadMoreBtn.className = 'w-full mb-3 text-green-400 text-sm font-semibold hover:text-green-300 py-2';
            loadMoreBtn.innerHTML = `<i class="fas fa-chevron-up mr-2"></i> Tampilkan ${Math.min(remaining, window.replyDisplayLimit)} balasan sebelumnya`;
            loadMoreBtn.onclick = () => loadMoreReplies(commentId);
            repliesContainer.prepend(loadMoreBtn);
        }
    });
}
// Render komentar utama (TAMPILAN FB-LIKE)
function renderComment(comment) {
    const currentUser = firebase.auth().currentUser;
    const liked = currentUser && comment.usersLiked && comment.usersLiked[currentUser.uid];
    const replyCount = comment.replies ? Object.keys(comment.replies).length : 0;

    const card = createSafeElement('div', 'fb-comment-card bg-gray-800/60 rounded-2xl p-4 mb-3 ring-1 ring-white/5 hover:ring-green-400/20 transition');
    card.id = `comment-${comment.key}`;

    const head = createSafeElement('div', 'flex items-start gap-3');
    const avatar = createSafeElement('div', 'w-10 h-10 rounded-full bg-gradient-to-br from-green-500/30 to-green-700/20 ring-1 ring-green-400/30 flex items-center justify-center text-green-300 font-bold shrink-0');
    avatar.textContent = (comment.username || '?').charAt(0).toUpperCase();
    head.appendChild(avatar);

    const headMain = createSafeElement('div', 'flex-grow min-w-0');
    const nameRow = createSafeElement('div', 'flex items-center justify-between gap-2');
    nameRow.appendChild(createSafeElement('p', 'text-sm font-semibold text-gray-100 truncate', comment.username));
    nameRow.appendChild(createSafeElement('span', 'text-[11px] text-gray-500 shrink-0', new Date(comment.timestamp).toLocaleString()));
    headMain.appendChild(nameRow);
    headMain.appendChild(createSafeElement('p', 'text-sm text-gray-200 leading-relaxed mt-1 break-words', comment.comment));

    const actions = createSafeElement('div', 'flex items-center gap-1 mt-3 border-t border-white/5 pt-2');
    const likeBtn = document.createElement('button');
    likeBtn.className = `fb-action flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold ${liked ? 'text-green-400 bg-green-500/10' : 'text-gray-400 hover:bg-white/5 hover:text-green-300'}`;
    likeBtn.innerHTML = `<i class="${liked ? 'fas' : 'far'} fa-thumbs-up text-sm"></i>`;
    likeBtn.appendChild(createSafeElement('span', '', String(comment.likes || 0)));
    likeBtn.title = 'Suka';
    likeBtn.onclick = () => handleLike(comment.key, false);
    actions.appendChild(likeBtn);

    const replyBtn = document.createElement('button');
    replyBtn.className = 'fb-action flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-gray-400 hover:bg-white/5 hover:text-green-300';
    replyBtn.innerHTML = `<i class="far fa-comment text-sm"></i><span>Balas</span>`;
    replyBtn.onclick = () => toggleReplies(comment.key);
    actions.appendChild(replyBtn);

    if (replyCount > 0) {
      const countBtn = document.createElement('button');
      countBtn.className = 'text-[11px] text-gray-400 hover:text-green-300 px-2 py-2';
      countBtn.textContent = `${replyCount} balasan`;
      countBtn.onclick = () => toggleReplies(comment.key);
      actions.appendChild(countBtn);
    }
    headMain.appendChild(actions);
    head.appendChild(headMain);
    card.appendChild(head);

    const repliesContainer = document.createElement('div');
    repliesContainer.id = `replies-container-${comment.key}`;
    repliesContainer.className = 'mt-3 ml-12 pl-3 border-l-2 border-green-500/30 hidden';
    card.appendChild(repliesContainer);

    const replyForm = document.createElement('form');
    replyForm.id = `reply-form-${comment.key}`;
    replyForm.className = 'mt-3 ml-12 hidden';
    replyForm.onsubmit = (e) => submitReply(e, comment.key);

    const inputRow = createSafeElement('div', 'flex items-start gap-2');
    const miniAvatar = createSafeElement('div', 'w-8 h-8 rounded-full bg-gray-700 flex items-center justify-center text-green-300 text-xs font-bold shrink-0');
    miniAvatar.textContent = (currentUser && currentUser.email ? currentUser.email : '?').charAt(0).toUpperCase();
    inputRow.appendChild(miniAvatar);

    const textareaWrap = createSafeElement('div', 'flex-grow min-w-0 bg-gray-700/70 rounded-2xl px-3 py-2');
    const textarea = document.createElement('textarea');
    textarea.id = `reply-input-${comment.key}`;
    textarea.className = 'w-full bg-transparent text-sm text-white placeholder-gray-400 resize-none outline-none';
    textarea.rows = 1;
    textarea.placeholder = `Balas ${comment.username}...`;
    textareaWrap.appendChild(textarea);
    inputRow.appendChild(textareaWrap);

    const sendBtn = createSafeElement('button', 'w-9 h-9 rounded-full bg-green-600 hover:bg-green-500 text-white flex items-center justify-center shrink-0 transition', '');
    sendBtn.type = 'submit';
    sendBtn.title = 'Kirim balasan';
    sendBtn.innerHTML = '<i class="fas fa-paper-plane text-sm"></i>';
    inputRow.appendChild(sendBtn);

    replyForm.appendChild(inputRow);
    card.appendChild(replyForm);
    return card;
}
// Ambil komentar (LOGIC TIDAK BERUBAH)
function fetchComments() {
   commentsRef.on('value', (snapshot) => {
     const container = document.getElementById('comments-container');
     const readMoreBtn = document.getElementById('read-more-btn');
     container.innerHTML = '';

     const allComments = [];
     snapshot.forEach((childSnapshot) => {
       allComments.unshift({ key: childSnapshot.key, ...childSnapshot.val() });
     });

     const displayCount = 5;
     const toDisplay = allComments.slice(0, displayCount);

     toDisplay.forEach((comment) => {
       container.appendChild(renderComment(comment));
     });

     if (allComments.length > displayCount) {
       readMoreBtn.style.display = 'block';
       readMoreBtn.className = 'w-full bg-gray-700 text-green-400 hover:bg-gray-600 p-3 rounded-xl font-semibold transition duration-200 mt-4';
       readMoreBtn.innerHTML = `<i class="fas fa-chevron-down mr-2"></i> Tampilkan ${allComments.length - displayCount} Komentar Lainnya`;
       window.remainingComments = allComments.slice(displayCount);
     } else {
       readMoreBtn.style.display = 'none';
     }
   });
}

// Tampilkan semua komentar (LOGIC TIDAK BERUBAH)
function showAllComments() {
   const container = document.getElementById('comments-container');
   const readMoreBtn = document.getElementById('read-more-btn');

   if (!window.remainingComments) return;

   window.remainingComments.forEach((comment) => {
     container.appendChild(renderComment(comment));
   });

   readMoreBtn.style.display = 'none';
}

window.onload = () => { fetchComments(); initReplyNotifications(); };