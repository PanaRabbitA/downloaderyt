document.addEventListener('DOMContentLoaded', () => {
    const urlInput = document.getElementById('url-input');
    const searchBtn = document.getElementById('search-btn');
    const loader = document.getElementById('loader');
    const errorMessage = document.getElementById('error-message');
    const videoInfo = document.getElementById('video-info');
    const thumbnail = document.getElementById('thumbnail');
    const videoTitle = document.getElementById('video-title');
    const formatSelect = document.getElementById('format-select');
    const downloadBtn = document.getElementById('download-btn');
    const downloadStatus = document.getElementById('download-status');
    const progressBar = document.getElementById('progress-bar');
    const statusText = document.getElementById('status-text');

    let currentUrl = '';

    searchBtn.addEventListener('click', async () => {
        const url = urlInput.value.trim();
        if (!url) {
            showError('Por favor ingresa un enlace válido.');
            return;
        }

        currentUrl = url;
        hideError();
        videoInfo.classList.add('hidden');
        downloadStatus.classList.add('hidden');
        loader.classList.remove('hidden');

        try {
            const response = await fetch(`/api/info?url=${encodeURIComponent(url)}`);
            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.detail || 'Error al obtener información del video.');
            }

            const data = await response.json();
            
            thumbnail.src = data.thumbnail || '';
            videoTitle.textContent = data.title || 'Video Desconocido';

            formatSelect.innerHTML = '<option value="">Selecciona una calidad...</option>';
            
            // Uniquely list options to avoid clutter, yt-dlp can return many similar formats
            const seen = new Set();
            const formats = data.formats.filter(f => {
                if (f.resolution === 'Unknown' && f.vcodec !== 'none') return false;
                const key = `${f.resolution}-${f.ext}`;
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            });

            // Sort: Video formats first by height (if available), then audio only
            formats.sort((a, b) => {
                if (a.vcodec === 'none' && b.vcodec !== 'none') return 1;
                if (a.vcodec !== 'none' && b.vcodec === 'none') return -1;
                
                const resA = parseInt(a.resolution.split('x')[1]) || 0;
                const resB = parseInt(b.resolution.split('x')[1]) || 0;
                return resB - resA;
            });
            
            formats.forEach(f => {
                const option = document.createElement('option');
                option.value = f.format_id;
                
                let size = '';
                if (f.filesize) {
                    size = ` - ${(f.filesize / 1024 / 1024).toFixed(1)} MB`;
                }

                if (f.vcodec === 'none') {
                    option.textContent = `🎵 Solo Audio (${f.ext})${size}`;
                } else {
                    option.textContent = `🎥 Video ${f.resolution} (${f.ext})${size}`;
                }
                formatSelect.appendChild(option);
            });

            loader.classList.add('hidden');
            videoInfo.classList.remove('hidden');

        } catch (error) {
            loader.classList.add('hidden');
            showError(error.message);
        }
    });

    downloadBtn.addEventListener('click', async () => {
        const formatId = formatSelect.value;
        if (!formatId) {
            showError('Por favor selecciona una calidad para descargar.');
            return;
        }

        hideError();
        downloadStatus.classList.remove('hidden');
        progressBar.style.width = '0%';
        statusText.textContent = 'Procesando descarga, por favor espera...';
        downloadBtn.disabled = true;

        try {
            let progress = 0;
            const progressInterval = setInterval(() => {
                progress += Math.random() * 5;
                if (progress > 90) progress = 90;
                progressBar.style.width = `${progress}%`;
            }, 500);

            const response = await fetch('/api/download', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    url: currentUrl,
                    format_id: formatId
                })
            });

            clearInterval(progressInterval);

            if (!response.ok) {
                const errData = await response.json().catch(() => ({}));
                throw new Error(errData.detail || 'Error en la descarga.');
            }

            progressBar.style.width = '100%';
            statusText.textContent = '¡Descarga completada!';

            const blob = await response.blob();
            const downloadUrl = window.URL.createObjectURL(blob);
            
            let filename = 'descarga';
            const disposition = response.headers.get('content-disposition');
            if (disposition && disposition.indexOf('attachment') !== -1) {
                const filenameRegex = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/;
                const matches = filenameRegex.exec(disposition);
                if (matches != null && matches[1]) { 
                    filename = matches[1].replace(/['"]/g, '');
                }
            } else {
                // If header parsing fails, try to guess extension from chosen option text
                const text = formatSelect.options[formatSelect.selectedIndex].text;
                if (text.includes('(mp4)')) filename += '.mp4';
                else if (text.includes('(m4a)')) filename += '.m4a';
                else if (text.includes('(webm)')) filename += '.webm';
            }

            const a = document.createElement('a');
            a.style.display = 'none';
            a.href = downloadUrl;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(downloadUrl);
            a.remove();

        } catch (error) {
            showError(error.message);
            statusText.textContent = 'La descarga falló.';
        } finally {
            downloadBtn.disabled = false;
        }
    });

    function showError(msg) {
        errorMessage.textContent = msg;
        errorMessage.classList.remove('hidden');
    }

    function hideError() {
        errorMessage.classList.add('hidden');
    }
});
