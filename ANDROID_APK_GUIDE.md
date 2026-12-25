# GitHub Actions দিয়ে Android APK তৈরি করার নিয়ম

এই প্রজেক্টটি এখন সরাসরি **GitHub Actions + Capacitor** দিয়ে **Android APK** তৈরি করার জন্য সম্পূর্ণ প্রস্তুত।

## ধাপসমূহ (খুব সহজ):

1. এই প্রজেক্টটি আপনার **GitHub Repository**-তে পুশ করুন।
2. GitHub-এ গিয়ে উপরের **Actions** ট্যাবে ক্লিক করুন।
3. বাম পাশে **Build Bangladesh Flight Simulator Android APK** সিলেক্ট করে **Run workflow** বাটনে ক্লিক করুন (অথবা `main` ব্রাঞ্চে পুশ করলেই এটি নিজে নিজে চালু হবে)।
4. বিল্ড শেষ হলে (প্রায় ৩–৫ মিনিট), **Artifacts** সেকশন থেকে **`Bangladesh-Flight-Simulator-APK`** ডাউনলোড করুন।
5. ডাউনলোড করা `.zip` ফাইলটি খুলে **`Bangladesh-Flight-Simulator.apk`** ফাইলটি আপনার অ্যান্ড্রয়েড ফোনে ইনস্টল করে খেলুন!

## APK-তে যা যা আগে থেকেই সেট করা আছে:
- স্বয়ংক্রিয় **Landscape (বড় স্ক্রিন)** মোড
- **Immersive Fullscreen** ও স্ক্রিন চালু রাখার ব্যবস্থা (`FLAG_KEEP_SCREEN_ON`)
- দ্রুত 3D গ্রাফিক্সের জন্য **WebGL Hardware Acceleration**
- অনলাইন মাল্টিপ্লেয়ার ও বাংলা ভয়েস অ্যালার্ট সাপোর্ট
