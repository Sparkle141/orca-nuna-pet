// macOS physical footprint in bytes for each Electron process.
#include <libproc.h>
#include <sys/resource.h>
#include <stdio.h>
#include <stdlib.h>

int main(int argc, char **argv) {
    for (int i = 1; i < argc; i++) {
        struct rusage_info_v2 info;
        if (proc_pid_rusage(atoi(argv[i]), RUSAGE_INFO_V2, (rusage_info_t *)&info)) return 1;
        printf("%llu\n", info.ri_phys_footprint);
    }
    return 0;
}
