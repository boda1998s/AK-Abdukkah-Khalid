#!/bin/sh
# يجهز ملفات AK PAGER بس للنشر على Cloudflare (تطبيق الشغل مش بيتنشر)
set -e
rm -rf dist && mkdir dist
cp cashier.html customer.html owner.html tv.html dist/
cp -r lib pager dist/
printf '<!doctype html><meta charset="utf-8"><title>AK PAGER</title><meta http-equiv="refresh" content="0;url=./pager/">\n' > dist/index.html
