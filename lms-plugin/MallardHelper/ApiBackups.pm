package Plugins::MallardHelper::ApiBackups;

# BACKUPS, SERVED BY LYRION (bug-list item 70, Step 5) — the server's lib/backup.js routes over Backup.pm:
#   GET    /mallard/api/backups                  { backups, schedule, keep }
#   POST   /mallard/api/backups                  { ok, backup } — one made now
#   POST   /mallard/api/backups/upload           (the backup file's JSON as the body) { ok, backup }
#   GET    /mallard/api/backups/<id>/download    the file, as an attachment
#   DELETE /mallard/api/backups/<id>             { ok }
#   POST   /mallard/api/backups/<id>/restore     { ok, written, restarting: false } — nothing restarts: the index rebuilds
#                                                from the documents' new revisions
#   POST   /mallard/api/settings/backup          { on?, hour?, days? } → { ok, schedule }

use strict;
use utf8;
use Plugins::MallardHelper::Backup;

sub routes { ('backups' => \&_list) }
sub posts { ('backups' => \&_make, 'backups/upload' => \&_upload, 'settings/backup' => \&_schedule) }
sub patterns { (['GET', qr{^backups/([^/]+)/download$}, \&_download], ['DELETE', qr{^backups/([^/]+)$}, \&_delete], ['POST', qr{^backups/([^/]+)/restore$}, \&_restore]) }

sub _fail {
	my ($done, $e) = @_;
	return $done->($e->{status} || 500, { error => $e->{message}, ($e->{server} ? (server => \1) : ()) }) if ref $e eq 'HASH';
	$done->(500, { error => "$e" || "Couldn't do that" });
}
sub _schedule0 { my ($s) = Plugins::MallardHelper::Store::doc('settings'); Plugins::MallardHelper::Backup::scheduleOf(ref $s eq 'HASH' ? $s->{backupSchedule} : undef) }

sub _list { my ($q, $done) = @_; $done->(200, { backups => Plugins::MallardHelper::Backup::list(), schedule => _schedule0(), keep => 0 + Plugins::MallardHelper::Backup::KEEP }) }
sub _make { my ($q, $done) = @_; my $b = eval { Plugins::MallardHelper::Backup::make('manual') }; $b ? $done->(200, { ok => \1, backup => $b }) : _fail($done, $@) }
sub _upload { my ($q, $done) = @_; my $b = eval { Plugins::MallardHelper::Backup::upload($q) }; $b ? $done->(200, { ok => \1, backup => $b }) : _fail($done, $@) }
sub _delete { my ($q, $done, $id) = @_; $done->(200, { ok => (Plugins::MallardHelper::Backup::remove($id) ? \1 : \0) }) }

sub _download {
	my ($q, $done, $id) = @_;
	my $p = Plugins::MallardHelper::Backup::fileOf($id) or return $done->(404, { error => "That backup isn't kept any more" });
	open(my $fh, '<:raw', $p) or return $done->(404, { error => "That backup isn't kept any more" });
	local $/; my $bytes = <$fh>; close $fh;
	$done->(200, \$bytes, { 'Content-Type' => 'application/json', 'Content-Disposition' => "attachment; filename=\"$id.json\"" });
}

sub _restore {
	my ($q, $done, $id) = @_;
	my $n = eval { Plugins::MallardHelper::Backup::restore($id) };
	return _fail($done, $@) unless defined $n;
	$done->(200, { ok => \1, written => 0 + $n, restarting => \0 });
}

sub _schedule {
	my ($q, $done) = @_;
	my $s = Plugins::MallardHelper::Backup::scheduleOf({ %{ _schedule0() }, %{ ref $q eq 'HASH' ? $q : {} } });
	Plugins::MallardHelper::ApiSettings::_save({ backupSchedule => $s }, $done) or return;
	$done->(200, { ok => \1, schedule => $s });
}

1;
