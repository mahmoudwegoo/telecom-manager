# نشر النظام على سيرفر (Deployment Guide)

## 1. اشتراك سيرفر (VPS)
- اشترك في **DigitalOcean** أو **Hetzner** أو أي VPS
- أقل سعر: $6-10 شهرياً (Hetzner: €3.99)
- نظام التشغيل: Ubuntu 22.04 أو 24.04

## 2. الاتصال بالسيرفر
```bash
ssh root@<IP-السيرفر>
```

## 3. تثبيت المتطلبات
```bash
# تحديث الحزم
apt update && apt upgrade -y

# تثبيت Node.js
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs git nginx

# التحقق
node --version
npm --version
```

## 4. تحميل المشروع
```bash
# إنشاء مستخدم للتطبيق
adduser telecom
usermod -aG sudo telecom
su - telecom

# تحميل الكود (ينقل الملفات من جهازك)
# من جهازك المحلي:
```

من جهازك المحلي - انسخ المشروع إلى السيرفر:
```bash
# أول مرة عشان ssh key
ssh-copy-id root@<IP>

# انسخ المشروع
scp -r C:\telecom-manager root@<IP>:/home/telecom/
```

## 5. تشغيل التطبيق
```bash
ssh root@<IP>
cd /home/telecom/telecom-manager
npm install --production

# نسخ إعدادات البيئة
cp .env.production .env

# تشغيل باستخدام PM2
npx pm2 start ecosystem.config.js
npx pm2 save
npx pm2 startup
```

## 6. إعداد Nginx (عشان تدخل باسم domain)
```bash
cat > /etc/nginx/sites-available/telecom << 'EOF'
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
EOF

ln -s /etc/nginx/sites-available/telecom /etc/nginx/sites-enabled/
nginx -t
systemctl restart nginx

# لو عايز SSL مجاني (HTTPS)
apt install -y certbot python3-certbot-nginx
certbot --nginx -d your-domain.com
```

## 7. الدخول للنظام
- http://your-domain.com
- اسم المستخدم: admin
- كلمة السر: admin123

## أوامر مهمة
```bash
# عرض حالة التطبيق
npx pm2 status

# مشاهدة logs
npx pm2 logs telecom-manager

# إعادة تشغيل
npx pm2 restart telecom-manager

# إيقاف
npx pm2 stop telecom-manager
```

## لو عايز domain مجاني
- استخدم **nip.io** أو **sslip.io**
- مثلاً: `http://<IP>.nip.io`
