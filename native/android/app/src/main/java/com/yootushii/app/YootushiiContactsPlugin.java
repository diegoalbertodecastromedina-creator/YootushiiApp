package com.yootushii.app;

import android.Manifest;
import android.database.Cursor;
import android.provider.ContactsContract;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "YootushiiContacts",
    permissions = {
        @Permission(alias = "contacts", strings = { Manifest.permission.READ_CONTACTS })
    }
)
public class YootushiiContactsPlugin extends Plugin {
    @PluginMethod
    public void listContacts(PluginCall call) {
        if (getPermissionState("contacts") != com.getcapacitor.PermissionState.GRANTED) {
            requestPermissionForAlias("contacts", call, "contactsPermissionResult");
            return;
        }
        readContacts(call);
    }

    @PermissionCallback
    private void contactsPermissionResult(PluginCall call) {
        if (getPermissionState("contacts") != com.getcapacitor.PermissionState.GRANTED) {
            call.reject("No autorizaste el acceso a tus contactos.");
            return;
        }
        readContacts(call);
    }

    private void readContacts(PluginCall call) {
        JSArray result = new JSArray();
        String[] projection = {
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
            ContactsContract.CommonDataKinds.Phone.NUMBER
        };
        try (Cursor cursor = getContext().getContentResolver().query(
            ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
            projection, null, null,
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " COLLATE NOCASE ASC"
        )) {
            if (cursor != null) {
                int nameColumn = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME);
                int phoneColumn = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER);
                java.util.HashSet<String> seen = new java.util.HashSet<>();
                while (cursor.moveToNext()) {
                    String name = nameColumn >= 0 ? cursor.getString(nameColumn) : "Contacto";
                    String phone = phoneColumn >= 0 ? cursor.getString(phoneColumn) : "";
                    if (phone == null || phone.trim().isEmpty()) continue;
                    String key = (name == null ? "" : name) + "|" + phone;
                    if (!seen.add(key)) continue;
                    JSObject contact = new JSObject();
                    contact.put("name", name == null ? "Contacto" : name);
                    JSArray phones = new JSArray();
                    phones.put(phone);
                    contact.put("tel", phones);
                    result.put(contact);
                }
            }
            JSObject response = new JSObject();
            response.put("contacts", result);
            call.resolve(response);
        } catch (Exception error) {
            call.reject("No se pudieron leer los contactos del teléfono.", error);
        }
    }
}
