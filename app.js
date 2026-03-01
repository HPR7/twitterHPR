// 1. Inicialización de Supabase con seguridad
let sb;

function initSupabase() {
    console.log("Iniciando conexión con Supabase...");
    try {
        if (!window.supabase) {
            console.error("La librería de Supabase no ha cargado aún.");
            return false;
        }
        if (!sb) {
            sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
            console.log("Cliente Supabase creado con éxito.");
        }
        return true;
    } catch (e) {
        console.error("Error al inicializar Supabase:", e);
        return false;
    }
}

// 2. Identificación del dispositivo (sin login)
let deviceId = localStorage.getItem('hpr_device_id');
if (!deviceId) {
    deviceId = 'dev_' + Math.random().toString(36).substr(2, 9);
    localStorage.setItem('hpr_device_id', deviceId);
}
let userProfile = null;

// 2. Enrutador simple por Hash
async function router() {
    const hash = window.location.hash || '#';
    const content = document.getElementById('content');

    if (hash === '#new') {
        renderNewPostForm();
    } else if (hash === '#profile') {
        renderProfile();
    } else {
        await renderFeed();
    }
}

async function renderFeed() {
    const content = document.getElementById('content');
    content.innerHTML = `
        <div class="loader-container">
            <div class="spinner"></div>
        </div>
    `;

    // Verificación de seguridad
    if (!initSupabase()) {
        content.innerHTML = `
            <div style="text-align:center; color:var(--accent-color); margin-top:2rem;">
                <p>⚠️ Error: No se pudo conectar con Supabase.</p>
                <p style="font-size:0.8rem; color:var(--text-secondary); margin-top:0.5rem;">
                   Asegúrate de que config.js tenga las credenciales correctas y de que tienes conexión a internet.
                </p>
                <button onclick="location.reload()" class="action-btn" style="margin-top:1rem; border:1px solid var(--accent-color)">Reintentar</button>
            </div>
        `;
        return;
    }

    try {
        console.log("Intentando obtener posts de Supabase...");
        // 1. Obtener posts
        const { data: posts, error: postError } = await sb
            .from('posts')
            .select('*')
            .order('created_at', { ascending: false });

        if (postError) {
            console.error("Error de Supabase (Posts):", postError);
            throw postError;
        }

        console.log("Posts recibidos:", posts ? posts.length : 0);

        // 2. Obtener likes (con seguridad por si la tabla no existe)
        let allLikes = [];
        try {
            const { data, error } = await sb.from('likes').select('post_id, device_id');
            if (!error && data) allLikes = data;
            console.log("Likes cargados:", allLikes.length);
        } catch (e) {
            console.warn("Error cargando likes:", e);
        }

        // 3. Obtener comentarios
        let allComments = [];
        try {
            const { data, error } = await sb.from('comments').select('*').order('created_at', { ascending: true });
            if (!error && data) {
                allComments = data;
                console.log("Comentarios cargados:", allComments.length);
            }
        } catch (e) {
            console.warn("Error cargando comentarios:", e);
        }

        // 4. Obtener perfiles
        let allProfiles = [];
        try {
            const { data, error } = await sb.from('profiles').select('*');
            if (!error && data) {
                allProfiles = data;
                userProfile = allProfiles.find(p => p.id === deviceId);
            }
        } catch (e) {
            console.warn("Error cargando perfiles:", e);
        }

        if (!posts || posts.length === 0) {
            content.innerHTML = `<p style="text-align:center; color:var(--text-secondary); margin-top:2rem;">No hay mensajes aún. ¡Sé el primero!</p>`;
            return;
        }

        content.innerHTML = posts.map(post => {
            const profile = allProfiles.find(p => p.id === post.author_id);
            const safeAuthorName = profile ? profile.username : `usuario_${post.author_id.slice(-4)}`;
            const safeContent = post.content || "";
            const postLikes = allLikes.filter(l => l.post_id == post.id);
            const isLiked = postLikes.some(l => l.device_id === deviceId);
            const postComments = allComments.filter(c => c.post_id == post.id);

            return `
                <div class="post-card animate-in" id="post-${post.id}">
                    <div class="post-header">
                        <span class="author-tag">@${safeAuthorName}</span>
                        <span class="date-tag">${new Date(post.created_at).toLocaleDateString()}</span>
                    </div>
                    <p class="post-content">${safeContent}</p>
                    ${post.image_url ? `
                        <div class="post-image-container">
                            <img src="${post.image_url}" class="post-image" loading="lazy">
                        </div>
                    ` : ''}
                    <div class="post-actions">
                        <button class="action-btn ${isLiked ? 'active' : ''}" onclick="toggleLike(${post.id}, ${isLiked})">
                            ${isLiked ? '❤️' : '🤍'} <span id="likes-${post.id}">${postLikes.length}</span>
                        </button>
                        <button class="action-btn" onclick="toggleComments(${post.id})">
                            💬 <span>${postComments.length}</span>
                        </button>
                        ${post.author_id === deviceId ? `<button class="action-btn delete" onclick="deletePost(${post.id})">🗑️</button>` : ''}
                    </div>
                    <div id="comments-section-${post.id}" class="comments-section" style="display:none;">
                        <div class="comments-list">
                            ${postComments.map(c => {
                const cProfile = allProfiles.find(p => p.id === c.author_id);
                const cName = cProfile ? cProfile.username : `usuario_${c.author_id.slice(-4)}`;
                return `
                                    <div class="comment-item">
                                        <span class="comment-author">@${cName}:</span>
                                        <span class="comment-text">${c.content}</span>
                                    </div>
                                `;
            }).join('')}
                        </div>
                        <div class="comment-input-container">
                            <input type="text" id="comment-input-${post.id}" placeholder="Escribe un comentario..." class="comment-input">
                            <button onclick="addComment(${post.id})" class="send-comment-btn">Enviar</button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

    } catch (err) {
        console.error("Error cargando feed:", err);
        content.innerHTML = `<p style="text-align:center; color:var(--accent-color); margin-top:2rem;">Error: ${err.message || 'No se pudo conectar con Supabase.'}</p>`;
    }
}

function renderNewPostForm() {
    const content = document.getElementById('content');
    if (!initSupabase()) {
        content.innerHTML = `<p style="text-align:center; color:var(--accent-color); margin-top:2rem;">Error: No se pudo conectar con Supabase.</p>`;
        return;
    }

    content.innerHTML = `
        <div class="post-card animate-in">
            <h2 style="margin-bottom:1rem; font-size:1.2rem">¿Qué estás pensando?</h2>
            <textarea id="post-text" placeholder="Escribe aquí tu mensaje..." rows="6" style="width:100%; background:rgba(255,255,255,0.05); border:1px solid var(--border-color); border-radius:12px; color:white; padding:1rem; font-size:1.1rem; outline:none; resize:none; font-family:inherit;"></textarea>
            
            <div id="image-preview-container" style="display:none; margin-top:1rem; position:relative;">
                <img id="image-preview" style="width:100%; border-radius:12px; max-height:300px; object-fit:cover;">
                <button id="remove-image" style="position:absolute; top:10px; right:10px; background:rgba(0,0,0,0.6); border:none; color:white; border-radius:50%; width:30px; height:30px; cursor:pointer;">✕</button>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:1.5rem">
                <label for="image-input" class="action-btn" style="cursor:pointer; font-size:1.5rem;">📸</label>
                <input type="file" id="image-input" accept="image/*" style="display:none;">
                <button id="submit-post" class="plus-btn" style="width:auto; padding:0 2rem; border-radius:30px; height:45px; margin-top:0; font-weight:600; cursor:pointer; font-size: 0.9rem;">Publicar</button>
            </div>
        </div>
    `;

    const imageInput = document.getElementById('image-input');
    const preview = document.getElementById('image-preview');
    const previewContainer = document.getElementById('image-preview-container');
    const removeBtn = document.getElementById('remove-image');

    imageInput.onchange = () => {
        const file = imageInput.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                preview.src = e.target.result;
                previewContainer.style.display = 'block';
            };
            reader.readAsDataURL(file);
        }
    };

    removeBtn.onclick = () => {
        imageInput.value = "";
        previewContainer.style.display = 'none';
    };

    document.getElementById('submit-post').onclick = async () => {
        const text = document.getElementById('post-text').value.trim();
        const file = imageInput.files[0];

        if (!text && !file) return alert("¡Escribe algo o sube una imagen!");

        const btn = document.getElementById('submit-post');
        btn.disabled = true;
        btn.innerText = "Subiendo...";

        try {
            let imageUrl = null;

            if (file) {
                const fileExt = file.name.split('.').pop();
                const fileName = `${Math.random()}.${fileExt}`;
                const filePath = `${fileName}`;

                const { data, error: uploadError } = await sb.storage
                    .from('imagenes_hpr')
                    .upload(filePath, file);

                if (uploadError) throw uploadError;

                const { data: { publicUrl } } = sb.storage
                    .from('imagenes_hpr')
                    .getPublicUrl(filePath);

                imageUrl = publicUrl;
            }

            const { error } = await sb.from('posts').insert([
                { content: text, author_id: deviceId, image_url: imageUrl }
            ]);

            if (error) throw error;
            window.location.hash = ''; // Volver al feed
        } catch (err) {
            alert("Error al publicar: " + err.message);
            btn.disabled = false;
            btn.innerText = "Publicar";
        }
    };
}

// 4. Funciones Globales (Acciones)
async function toggleLike(postId, alreadyLiked) {
    if (!initSupabase()) return;
    try {
        if (alreadyLiked) {
            // Quitar Like
            await sb.from('likes').delete().match({ post_id: postId, device_id: deviceId });
        } else {
            // Dar Like
            await sb.from('likes').insert([{ post_id: postId, device_id: deviceId }]);
        }
        renderFeed(); // Recargar para actualizar contadores
    } catch (err) {
        console.error("Error con el like:", err);
    }
}

async function deletePost(postId) {
    if (!initSupabase()) return;
    if (!confirm("¿Seguro que quieres borrar este mensaje?")) return;

    try {
        const { error } = await sb.from('posts').delete().eq('id', postId);
        if (error) throw error;
        renderFeed(); // Recargar el feed
    } catch (err) {
        alert("Error al borrar: " + err.message);
    }
}

function toggleComments(postId) {
    const section = document.getElementById(`comments-section-${postId}`);
    section.style.display = section.style.display === 'none' ? 'block' : 'none';
}

async function addComment(postId) {
    if (!initSupabase()) return;
    if (!userProfile) {
        showRegistrationModal();
        return;
    }

    const input = document.getElementById(`comment-input-${postId}`);
    const text = input.value.trim();
    if (!text) return;

    try {
        const { error } = await sb.from('comments').insert([
            { post_id: postId, author_id: deviceId, content: text }
        ]);
        if (error) throw error;
        renderFeed(); // Recargar para mostrar el nuevo comentario
    } catch (err) {
        alert("Error al comentar: " + err.message);
    }
}

function showRegistrationModal() {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'registration-modal';
    overlay.style.display = 'flex';

    overlay.innerHTML = `
        <div class="modal-content animate-in">
            <h2 class="modal-title">¡Regístrate para Hablar!</h2>
            <p class="modal-description">Elige un nombre de usuario para empezar a comentar y razonar con la comunidad.</p>
            <input type="text" id="reg-username" placeholder="@tu_alias" class="register-input">
            <button id="confirm-register" class="register-btn">Registrarme</button>
            <button onclick="document.getElementById('registration-modal').remove()" style="background:none; border:none; color:var(--text-secondary); margin-top:1.5rem; cursor:pointer;">Quizás más tarde</button>
        </div>
    `;

    document.body.appendChild(overlay);

    document.getElementById('confirm-register').onclick = async () => {
        let username = document.getElementById('reg-username').value.trim();
        if (!username) return alert("Por favor, elige un nombre.");
        if (!username.startsWith('@')) username = '@' + username;
        username = username.slice(1); // Guardamos sin el @ por consistencia en la DB

        const btn = document.getElementById('confirm-register');
        btn.disabled = true;
        btn.innerText = "Registrando...";

        try {
            const { error } = await sb.from('profiles').insert([
                { id: deviceId, username: username }
            ]);
            if (error) throw error;

            userProfile = { id: deviceId, username: username };
            overlay.remove();
            alert("¡Registro completado! Ya puedes comentar.");
            renderFeed();
        } catch (err) {
            console.error("Error detallado de registro:", err);
            alert("Error en el registro: " + (err.message || "Por favor, intenta con otro nombre."));
            btn.disabled = false;
            btn.innerText = "Registrarme";
        }
    };
}

async function renderProfile() {
    const content = document.getElementById('content');
    if (!initSupabase()) return;

    content.innerHTML = `
        <div class="loader-container">
            <div class="spinner"></div>
        </div>
    `;

    // Intentar obtener perfil actualizado
    try {
        const { data, error } = await sb.from('profiles').select('*').eq('id', deviceId).single();
        if (!error && data) userProfile = data;
    } catch (e) { }

    if (!userProfile) {
        content.innerHTML = `
            <div class="post-card animate-in" style="text-align:center;">
                <h2 class="modal-title">¿Aún sin nombre?</h2>
                <p class="modal-description">Regístrate para personalizar tu perfil y poder comentar.</p>
                <button onclick="showRegistrationModal()" class="register-btn">Regístrate ahora</button>
            </div>
        `;
        return;
    }

    content.innerHTML = `
        <div class="post-card animate-in">
            <div style="text-align:center; margin-bottom:2rem;">
                <div style="width:80px; height:80px; background:linear-gradient(135deg, var(--secondary-color), var(--accent-color)); border-radius:50%; margin:0 auto 1rem; display:flex; justify-content:center; align-items:center; font-size:2rem; color:white; border:4px solid rgba(255,255,255,0.1)">
                    ${userProfile.username ? userProfile.username[0].toUpperCase() : '?'}
                </div>
                <h2 class="modal-title">@${userProfile.username}</h2>
                <p class="tagline">Tu Identidad en HPR</p>
            </div>

            <div style="background:rgba(255,255,255,0.03); padding:1.5rem; border-radius:16px; border:1px solid var(--border-color);">
                <label style="display:block; font-size:0.8rem; color:var(--text-secondary); margin-bottom:0.5rem; text-transform:uppercase; letter-spacing:1px;">Cambiar nombre de usuario</label>
                <input type="text" id="new-username" value="@${userProfile.username}" class="register-input" style="margin-bottom:1rem;">
                <button id="update-profile-btn" class="register-btn">Actualizar Perfil</button>
            </div>
            
            <p style="text-align:center; font-size:0.8rem; color:var(--text-secondary); margin-top:2rem;">ID de dispositivo: ${deviceId.slice(0, 8)}...</p>
        </div>
    `;

    document.getElementById('update-profile-btn').onclick = async () => {
        let newName = document.getElementById('new-username').value.trim();
        if (!newName) return alert("El nombre no puede estar vacío.");
        if (newName.startsWith('@')) newName = newName.slice(1);

        const btn = document.getElementById('update-profile-btn');
        btn.disabled = true;
        btn.innerText = "Guardando...";

        try {
            const { error } = await sb.from('profiles').update({ username: newName }).eq('id', deviceId);
            if (error) throw error;

            userProfile.username = newName;
            alert("¡Perfil actualizado con éxito!");
            renderProfile(); // Refrescar vista
        } catch (err) {
            alert("Error: Es posible que ese nombre ya esté en uso.");
            btn.disabled = false;
            btn.innerText = "Actualizar Perfil";
        }
    };
}

// 5. Listeners
window.addEventListener('hashchange', router);
window.addEventListener('load', router);

document.getElementById('btn-home').onclick = () => window.location.hash = '';
document.getElementById('btn-new').onclick = () => window.location.hash = 'new';
document.getElementById('btn-profile').onclick = () => window.location.hash = 'profile';

// 6. Nuevo: Botón de Perfil (si quieres añadirlo después al HTML)
// Por ahora, activémoslo por consola o por URL #profile
